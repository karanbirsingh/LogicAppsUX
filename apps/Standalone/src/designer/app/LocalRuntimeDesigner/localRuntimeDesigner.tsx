import type { AppDispatch, RootState } from '../../state/store';
import { LocalRuntimeHttpClient } from './httpClient';
import { changeRunId, setRunHistoryEnabled, setMonitoringView, setReadOnly } from '../../state/workflowLoadingSlice';
import {
  StandardConnectionService,
  StandardOperationManifestService,
  StandardSearchService,
  BaseOAuthService,
  BaseGatewayService,
  BaseFunctionService,
  BaseAppServiceService,
  StandardRunService,
  StandardCustomCodeService,
  ResourceIdentityType,
  BaseTenantService,
  BaseCognitiveServiceService,
  BaseRoleService,
  InitRunService,
} from '@microsoft/logic-apps-shared';
import type { ContentType, LogicAppsV2 } from '@microsoft/logic-apps-shared';
import {
  DesignerProvider,
  BJSWorkflowProvider,
  Designer,
  CombineInitializeVariableDialog,
  TriggerDescriptionDialog,
  RunHistoryPanel,
} from '@microsoft/logic-apps-designer';
import { useCallback, useEffect, useState, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useQueryClient } from '@tanstack/react-query';
import { LocalRuntimeCommandBar } from './commandBar';

// Helper to build the base URL with dynamic port
// Format: /localRuntime/{port}/runtime/webhooks/workflow/api/management
const getLocalRuntimeBaseUrl = (port: number) => `/localRuntime/${port}/runtime/webhooks/workflow/api/management`;
const getLocalRuntimeProxyBase = (port: number) => `/localRuntime/${port}`;

const httpClient = new LocalRuntimeHttpClient();

// Create all services dynamically based on port
const createServices = (port: number) => {
  const baseUrl = getLocalRuntimeBaseUrl(port);
  const proxyBase = getLocalRuntimeProxyBase(port);

  const connectionService = new StandardConnectionService({
    baseUrl,
    apiVersion: '2018-11-01',
    httpClient,
    writeConnection: () => Promise.resolve(),
    apiHubServiceDetails: {
      apiVersion: '2018-07-01-preview',
      baseUrl: proxyBase,
      subscriptionId: 'local',
      resourceGroup: 'local',
      location: 'local',
      httpClient,
    },
    workflowAppDetails: {
      appName: 'std-runtime-local',
      identity: { type: ResourceIdentityType.SYSTEM_ASSIGNED },
    },
    readConnections: () => Promise.resolve({}),
  });

  const operationManifestService = new StandardOperationManifestService({
    apiVersion: '2018-11-01',
    baseUrl,
    httpClient,
  });

  const searchService = new StandardSearchService({
    baseUrl,
    apiVersion: '2018-11-01',
    httpClient,
    apiHubServiceDetails: {
      apiVersion: '2018-07-01-preview',
      subscriptionId: 'local',
      location: 'local',
    },
    isDev: true,
    showStatefulOperations: true,
  });

  const oAuthService = new BaseOAuthService({
    apiVersion: '2018-11-01',
    baseUrl,
    httpClient,
    subscriptionId: 'local',
    resourceGroup: 'local',
    location: 'local',
  });

  const gatewayService = new BaseGatewayService({
    baseUrl,
    httpClient,
    apiVersions: {
      subscription: '2018-11-01',
      gateway: '2016-06-01',
    },
  });

  const tenantService = new BaseTenantService({
    baseUrl,
    apiVersion: '2017-08-01',
    httpClient,
  });

  const functionService = new BaseFunctionService({
    baseUrl,
    apiVersion: '2018-11-01',
    httpClient,
    subscriptionId: 'local',
  });

  const appServiceService = new BaseAppServiceService({
    baseUrl,
    apiVersion: '2018-11-01',
    httpClient,
    subscriptionId: 'local',
  });

  const roleService = new BaseRoleService({
    baseUrl,
    apiVersion: '2022-05-01-preview',
    httpClient,
    subscriptionId: 'local',
    tenantId: 'local',
    userIdentityId: 'local',
    appIdentityId: 'local',
  });

  const cognitiveServiceService = new BaseCognitiveServiceService({
    apiVersion: '2023-10-01-preview',
    baseUrl,
    httpClient,
  });

  const customCodeService = new StandardCustomCodeService({
    apiVersion: '2018-11-01',
    baseUrl,
    subscriptionId: 'local',
    resourceGroup: 'local',
    appName: 'std-runtime-local',
    workflowName: 'workflow',
    httpClient,
  });

  return {
    connectionService,
    operationManifestService,
    searchService,
    oAuthService,
    gatewayService,
    tenantService,
    functionService,
    appServiceService,
    roleService,
    cognitiveServiceService,
    customCodeService,
  };
};

const uiInteractionsService = {
  getAddButtonMenuItems: () => [],
  getNodeContextMenuItems: () => [],
};

const hostService = {
  fetchAndDisplayContent: (title: string, url: string, type: ContentType) => console.log('fetchAndDisplayContent:', title, url, type),
  openWorkflowParametersBlade: () => console.log('openWorkflowParametersBlade'),
  openConnectionResource: (connectionId: string) => console.log('openConnectionResource:', connectionId),
};

let designerRenderCount = 0;

export const LocalRuntimeDesigner = () => {
  designerRenderCount++;
  console.log('[LocalRuntimeDesigner] Render #', designerRenderCount);

  const dispatch = useDispatch<AppDispatch>();

  // Use individual selectors to avoid re-renders from object reference changes
  const isDarkMode = useSelector((state: RootState) => state.workflowLoader.isDarkMode);
  const language = useSelector((state: RootState) => state.workflowLoader.language);
  const hostOptions = useSelector((state: RootState) => state.workflowLoader.hostOptions);
  const selectedWorkflow = useSelector((state: RootState) => state.workflowLoader.localRuntimeWorkflow);
  const workflowDefinition = useSelector((state: RootState) => state.workflowLoader.workflowDefinition);
  const connections = useSelector((state: RootState) => state.workflowLoader.connections);
  const isMonitoringView = useSelector((state: RootState) => state.workflowLoader.isMonitoringView);
  const showRunHistory = useSelector((state: RootState) => state.workflowLoader.showRunHistory);
  const runId = useSelector((state: RootState) => state.workflowLoader.runId);
  const localRuntimePort = useSelector((state: RootState) => state.workflowLoader.localRuntimePort);

  // Memoize the base URL based on the port
  const baseUrl = useMemo(() => getLocalRuntimeBaseUrl(localRuntimePort), [localRuntimePort]);

  // Create all services dynamically when port changes
  const services = useMemo(() => createServices(localRuntimePort), [localRuntimePort]);

  // State for run instance data
  const [runInstanceData, setRunInstanceData] = useState<LogicAppsV2.RunInstanceDefinition | null>(null);

  console.log(
    '[LocalRuntimeDesigner] selectedWorkflow:',
    selectedWorkflow,
    'port:',
    localRuntimePort,
    'hasDefinition:',
    !!workflowDefinition,
    'isMonitoringView:',
    isMonitoringView
  );

  // Fetch run instance when runId changes
  useEffect(() => {
    console.log('[LocalRuntimeDesigner] runId effect - runId:', runId, 'selectedWorkflow:', selectedWorkflow);
    if (!runId || !selectedWorkflow) {
      setRunInstanceData(null);
      return;
    }

    const fetchRunInstance = async () => {
      try {
        console.log('[LocalRuntimeDesigner] Fetching run instance:', runId);
        const response = await httpClient.get<LogicAppsV2.RunInstanceDefinition>({
          uri: `${baseUrl}/workflows/${selectedWorkflow}/runs/${runId}`,
          queryParameters: {
            'api-version': '2018-11-01',
            $expand: 'properties/actions,workflow/properties',
          },
        });
        console.log('[LocalRuntimeDesigner] Run instance fetched:', response);
        setRunInstanceData(response);
      } catch (error) {
        console.error('Failed to fetch run instance:', error);
        setRunInstanceData(null);
      }
    };

    fetchRunInstance();
  }, [runId, selectedWorkflow, baseUrl]);

  // Get React Query client to invalidate runs cache when workflow changes
  const queryClient = useQueryClient();

  // Invalidate runs cache when workflow or port changes so each workflow gets fresh run history
  useEffect(() => {
    if (selectedWorkflow) {
      // Clear the runs cache so the panel fetches fresh data for the new workflow
      queryClient.invalidateQueries({ queryKey: ['runs'] });
      queryClient.removeQueries({ queryKey: ['runs'] });
    }
  }, [selectedWorkflow, localRuntimePort, queryClient]);

  // Callback when a run is selected from the panel
  const onRunSelected = useCallback(
    (selectedRunId: string) => {
      console.log('[LocalRuntimeDesigner] onRunSelected called with:', selectedRunId);
      dispatch(changeRunId(selectedRunId));
      dispatch(setMonitoringView(true));
      dispatch(setReadOnly(true));
    },
    [dispatch]
  );

  // Create run service with the selected workflow name - memoized to recreate when workflow or port changes
  const runService = useMemo(() => {
    console.log('[LocalRuntimeDesigner] Creating new runService with baseUrl:', baseUrl, 'workflow:', selectedWorkflow);
    const service = new StandardRunService({
      apiVersion: '2018-11-01',
      baseUrl,
      workflowName: selectedWorkflow || 'BasicStatefulWorkflow',
      httpClient,
      isDev: true,
    });
    // Also update the global singleton so RunService() calls use the correct workflow
    InitRunService(service);
    return service;
  }, [selectedWorkflow, baseUrl]);

  const workflowService = useMemo(
    () => ({
      getCallbackUrl: async (triggerName: string) => {
        // Get the callback URL from the local runtime
        try {
          const response = await httpClient.post<{ value: string; method: string }, Record<string, never>>({
            uri: `${baseUrl}/workflows/${selectedWorkflow}/triggers/${triggerName}/listCallbackUrl`,
          });
          return { value: response.value, method: response.method || 'POST' };
        } catch {
          return { method: 'POST', value: `http://localhost:${localRuntimePort}/api/${selectedWorkflow}/triggers/${triggerName}/invoke` };
        }
      },
    }),
    [selectedWorkflow, baseUrl, localRuntimePort]
  );

  const designerProviderProps = {
    services: {
      ...services,
      workflowService,
      hostService,
      runService,
      uiInteractionsService,
    },
    readOnly: isMonitoringView,
    isMonitoringView,
    isDarkMode,
    useLegacyWorkflowParameters: false,
    showConnectionsPanel: false,
    hostOptions,
  };

  console.log(
    '[LocalRuntimeDesigner] Rendering - runId:',
    runId,
    'runInstanceData:',
    runInstanceData,
    'isMonitoringView:',
    isMonitoringView
  );

  return (
    <>
      <LocalRuntimeCommandBar />
      <DesignerProvider
        key={`${localRuntimePort}-${selectedWorkflow || 'no-workflow'}`}
        id={`${localRuntimePort}-${selectedWorkflow || 'no-workflow'}`}
        locale={language}
        options={{ ...designerProviderProps }}
      >
        {workflowDefinition ? (
          <BJSWorkflowProvider
            workflow={{
              definition: workflowDefinition,
              connectionReferences: connections,
              parameters: {},
              kind: 'stateful',
            }}
            runInstance={runInstanceData}
            isMultiVariableEnabled={hostOptions.enableMultiVariable && !isMonitoringView}
          >
            <div style={{ display: 'flex', flexDirection: 'row', height: 'calc(100vh - 88px)' }}>
              <RunHistoryPanel
                collapsed={!showRunHistory}
                onClose={() => dispatch(setRunHistoryEnabled(false))}
                onRunSelected={onRunSelected}
              />
              <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, overflow: 'hidden' }}>
                <Designer />
                <CombineInitializeVariableDialog />
                <TriggerDescriptionDialog workflowId={selectedWorkflow || 'local'} />
              </div>
            </div>
          </BJSWorkflowProvider>
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '80vh',
              gap: '20px',
            }}
          >
            <h2>Local Runtime Designer</h2>
            <p>Select a workflow from the dropdown above to start editing.</p>
            <p style={{ fontSize: '12px', color: '#666' }}>
              Make sure the StandardRuntimeHost is running on port {localRuntimePort}.
              <br />
              Start it with: <code>.\scripts\start-runtime.ps1</code> from BPM/tools/devtools/be-runtime-local
            </p>
          </div>
        )}
      </DesignerProvider>
    </>
  );
};
