import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../state/store';
import {
  setLocalRuntimeWorkflow,
  loadWorkflowFromRuntime,
  setRunHistoryEnabled,
  changeRunId,
  setMonitoringView,
  setReadOnly,
} from '../../state/workflowLoadingSlice';
import { LocalRuntimeHttpClient } from './httpClient';
import {
  CommandBar,
  type ICommandBarItemProps,
  Dropdown,
  type IDropdownOption,
  Spinner,
  SpinnerSize,
  MessageBar,
  MessageBarType,
} from '@fluentui/react';
import './commandBar.css';

// Helper to build the base URL with dynamic port
const getLocalRuntimeBaseUrl = (port: number) => `/localRuntime/${port}/runtime/webhooks/workflow/api/management`;

interface WorkflowInfo {
  name: string;
  id: string;
  kind?: string;
  triggers?: Record<string, { type: string; kind: string }>;
  properties?: {
    flowState?: string;
  };
}

interface WorkflowsResponse {
  value: WorkflowInfo[];
}

const httpClient = new LocalRuntimeHttpClient();

let renderCount = 0;

export const LocalRuntimeCommandBar = () => {
  renderCount++;
  console.log('[CommandBar] Render #', renderCount);

  const dispatch = useDispatch<AppDispatch>();
  const selectedWorkflow = useSelector((state: RootState) => {
    console.log('[CommandBar] Selecting localRuntimeWorkflow:', state.workflowLoader.localRuntimeWorkflow);
    return state.workflowLoader.localRuntimeWorkflow;
  });
  const showRunHistory = useSelector((state: RootState) => state.workflowLoader.showRunHistory);
  const isMonitoringView = useSelector((state: RootState) => state.workflowLoader.isMonitoringView);
  const localRuntimePort = useSelector((state: RootState) => state.workflowLoader.localRuntimePort);

  const [workflows, setWorkflows] = useState<WorkflowInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [runtimeStatus, setRuntimeStatus] = useState<'checking' | 'online' | 'offline'>('checking');

  // Check runtime status and load workflows - runs when port changes
  useEffect(() => {
    console.log('[CommandBar] useEffect running - fetching workflows from port', localRuntimePort);
    let cancelled = false;

    // Compute the URL inside the effect to ensure we use the latest port value
    const effectBaseUrl = getLocalRuntimeBaseUrl(localRuntimePort);

    const fetchWorkflows = async () => {
      console.log('[CommandBar] fetchWorkflows start, port:', localRuntimePort);
      setLoading(true);
      setError(null);
      setRuntimeStatus('checking');

      try {
        const response = await httpClient.get<WorkflowsResponse | WorkflowInfo[]>({
          uri: `${effectBaseUrl}/workflows`,
          queryParameters: {
            'api-version': '2018-11-01',
          },
        });

        console.log('[CommandBar] fetchWorkflows response:', response);

        if (cancelled) {
          console.log('[CommandBar] fetchWorkflows cancelled');
          return;
        }

        // Handle both array response and {value: [...]} response
        const workflowList = Array.isArray(response) ? response : response.value || [];
        console.log('[CommandBar] Setting workflows:', workflowList.length, workflowList);
        setWorkflows(workflowList);
        setRuntimeStatus('online');

        // Auto-select first workflow if none selected
        if (workflowList.length > 0) {
          const firstWorkflow = workflowList[0].name;
          console.log('[CommandBar] Auto-selecting workflow:', firstWorkflow);
          dispatch(setLocalRuntimeWorkflow(firstWorkflow));
          dispatch(loadWorkflowFromRuntime(firstWorkflow));
        }
      } catch (err: unknown) {
        if (cancelled) {
          return;
        }
        console.error('[CommandBar] Failed to load workflows from local runtime:', err);
        setError(`Cannot connect to local runtime. Make sure StandardRuntimeHost is running on port ${localRuntimePort}.`);
        setRuntimeStatus('offline');
      } finally {
        if (!cancelled) {
          console.log('[CommandBar] fetchWorkflows complete, setting loading=false');
          setLoading(false);
        }
      }
    };

    fetchWorkflows();

    return () => {
      console.log('[CommandBar] useEffect cleanup');
      cancelled = true;
    };
  }, [dispatch, localRuntimePort]); // Re-fetch when port changes

  const handleRefresh = useCallback(async () => {
    console.log('[CommandBar] handleRefresh, port:', localRuntimePort);
    setLoading(true);
    setError(null);

    const refreshBaseUrl = getLocalRuntimeBaseUrl(localRuntimePort);

    try {
      const response = await httpClient.get<WorkflowsResponse | WorkflowInfo[]>({
        uri: `${refreshBaseUrl}/workflows`,
        queryParameters: {
          'api-version': '2018-11-01',
        },
      });

      // Handle both array response and {value: [...]} response
      const workflowList = Array.isArray(response) ? response : response.value || [];
      console.log('[CommandBar] handleRefresh workflows:', workflowList.length, workflowList);
      setWorkflows(workflowList);
      setRuntimeStatus('online');

      if (selectedWorkflow) {
        dispatch(loadWorkflowFromRuntime(selectedWorkflow));
      }
    } catch (err: unknown) {
      console.error('Failed to refresh workflows:', err);
      setError('Cannot connect to local runtime.');
      setRuntimeStatus('offline');
    } finally {
      setLoading(false);
    }
  }, [dispatch, selectedWorkflow, localRuntimePort]);

  const handleWorkflowChange = useCallback(
    (_: any, option?: IDropdownOption) => {
      console.log('[CommandBar] handleWorkflowChange:', option);
      if (option) {
        const workflowName = option.key as string;
        dispatch(setLocalRuntimeWorkflow(workflowName));
        dispatch(loadWorkflowFromRuntime(workflowName));
        dispatch(changeRunId(undefined)); // Clear any selected run
      }
    },
    [dispatch]
  );

  const handleTriggerWorkflow = useCallback(async () => {
    if (!selectedWorkflow) {
      return;
    }

    // Find the selected workflow to get its trigger name
    const workflowInfo = workflows.find((wf: WorkflowInfo) => wf.name === selectedWorkflow);
    const triggerNames = workflowInfo?.triggers ? Object.keys(workflowInfo.triggers) : [];

    if (triggerNames.length === 0) {
      alert(`No triggers found for workflow "${selectedWorkflow}"`);
      return;
    }

    // Use the first trigger (most workflows have one HTTP trigger)
    const triggerName = triggerNames[0];

    // Check if it's an Agent workflow - those can't be triggered directly
    if (workflowInfo?.kind === 'Agent') {
      alert('Agent workflows cannot be triggered directly. Use the A2A protocol instead.');
      return;
    }

    const triggerBaseUrl = getLocalRuntimeBaseUrl(localRuntimePort);

    try {
      const response = await httpClient.post<unknown, Record<string, never>>({
        uri: `${triggerBaseUrl}/workflows/${selectedWorkflow}/triggers/${triggerName}/run`,
        queryParameters: {
          'api-version': '2018-11-01',
        },
        content: {},
      });
      console.log('Workflow triggered:', response);
      alert(`Workflow "${selectedWorkflow}" triggered successfully via trigger "${triggerName}"!`);
    } catch (err: unknown) {
      console.error('Failed to trigger workflow:', err);
      const errorMessage = err instanceof Error ? err.message : JSON.stringify(err);
      alert(`Failed to trigger workflow: ${errorMessage}`);
    }
  }, [selectedWorkflow, workflows, localRuntimePort]);

  const handleToggleRunHistory = useCallback(() => {
    dispatch(setRunHistoryEnabled(!showRunHistory));
  }, [dispatch, showRunHistory]);

  const handleExitMonitoring = useCallback(() => {
    dispatch(setMonitoringView(false));
    dispatch(setReadOnly(false));
    dispatch(changeRunId(undefined));
  }, [dispatch]);

  const workflowOptions: IDropdownOption[] = workflows.map((wf: WorkflowInfo) => ({
    key: wf.name,
    text: wf.name,
  }));

  console.log('[CommandBar] workflowOptions:', workflowOptions, 'loading:', loading, 'runtimeStatus:', runtimeStatus);

  const commandItems: ICommandBarItemProps[] = [
    // Show "Exit Monitoring" button when in monitoring view
    ...(isMonitoringView
      ? [
          {
            key: 'exitMonitoring',
            text: 'Exit Monitoring',
            iconProps: { iconName: 'Edit' },
            onClick: handleExitMonitoring,
          },
        ]
      : []),
    {
      key: 'refresh',
      text: 'Refresh',
      iconProps: { iconName: 'Refresh' },
      onClick: handleRefresh,
    },
    {
      key: 'trigger',
      text: 'Trigger Workflow',
      iconProps: { iconName: 'Play' },
      onClick: handleTriggerWorkflow,
      disabled: !selectedWorkflow || runtimeStatus !== 'online' || isMonitoringView,
    },
    {
      key: 'monitoring',
      text: showRunHistory ? 'Hide Runs' : 'View Runs',
      iconProps: { iconName: showRunHistory ? 'ChromeClose' : 'History' },
      onClick: handleToggleRunHistory,
      disabled: !selectedWorkflow,
    },
  ];

  const farItems: ICommandBarItemProps[] = [
    {
      key: 'status',
      onRender: () => (
        <div className="runtime-status">
          <span
            className={`status-indicator ${runtimeStatus}`}
            title={
              runtimeStatus === 'online'
                ? `Runtime connected on port ${localRuntimePort}`
                : runtimeStatus === 'offline'
                  ? `Runtime offline on port ${localRuntimePort}`
                  : 'Checking...'
            }
          />
          <span className="status-text">
            {runtimeStatus === 'online' ? `Port ${localRuntimePort}` : runtimeStatus === 'offline' ? 'Offline' : ''}
          </span>
        </div>
      ),
    },
  ];

  return (
    <div className="local-runtime-command-bar">
      {error && (
        <MessageBar messageBarType={MessageBarType.warning} onDismiss={() => setError(null)} dismissButtonAriaLabel="Close">
          {error}
        </MessageBar>
      )}
      <div className="command-bar-container">
        <div className="workflow-selector">
          <span className="selector-label">Workflow:</span>
          {loading ? (
            <Spinner size={SpinnerSize.small} label="Loading..." />
          ) : (
            <Dropdown
              placeholder="Select a workflow"
              options={workflowOptions}
              selectedKey={selectedWorkflow}
              onChange={handleWorkflowChange}
              disabled={runtimeStatus !== 'online'}
              styles={{ root: { minWidth: 200 } }}
            />
          )}
        </div>
        <CommandBar items={commandItems} farItems={farItems} styles={{ root: { flex: 1 } }} />
      </div>
    </div>
  );
};
