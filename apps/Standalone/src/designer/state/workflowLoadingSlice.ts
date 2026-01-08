/* eslint-disable @typescript-eslint/no-empty-function */
import { getStateHistory, setStateHistory } from './historyHelpers';
import type { RootState } from './store';
import type { ConnectionReferences, WorkflowParameter } from '@microsoft/logic-apps-designer';
import type { LogicAppsV2 } from '@microsoft/logic-apps-shared';
import type { PayloadAction } from '@reduxjs/toolkit';
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { readJsonFiles } from './helper';

export type HostingPlanTypes = 'standard' | 'consumption' | 'hybrid';

export type EnvironmentType = 'local' | 'azure' | 'localRuntime';

export interface WorkflowLoadingState {
  resourcePath?: string;
  appId?: string;
  workflowName?: string;
  runId?: string;
  workflowDefinition: LogicAppsV2.WorkflowDefinition | null;
  runInstance: LogicAppsV2.RunInstanceDefinition | null;
  connections: ConnectionReferences;
  isReadOnly: boolean;
  isMonitoringView: boolean;
  isDarkMode: boolean;
  hostingPlan: HostingPlanTypes;
  isLocal: boolean;
  isUnitTest: boolean;
  showChatBot?: boolean;
  showRunHistory?: boolean;
  parameters: Record<string, WorkflowParameter>;
  showConnectionsPanel?: boolean;
  showEdgeDrawing?: boolean; // show edge drawing
  workflowKind?: string;
  language: string;
  areCustomEditorsEnabled?: boolean;
  suppressDefaultNodeSelect?: boolean;
  hostOptions: {
    displayRuntimeInfo: boolean; // show info about where the action is run(i.e. InApp/Shared/Custom)
    stringOverrides?: Record<string, string>; // string overrides for localization
    maxStateHistorySize?: number; // maximum number of states to save in history for undo/redo
    collapseGraphsByDefault?: boolean; // collapse scope by default
    enableMultiVariable?: boolean; // supports creating multiple variables in one action
  };
  showPerformanceDebug?: boolean;
  runFiles: any[];
  queryCachePersist?: boolean;
  // Local runtime (StandardRuntimeHost) specific state
  environment: EnvironmentType;
  localRuntimeWorkflow?: string;
  localRuntimePort: number;
}

const initialState: WorkflowLoadingState = {
  appId: undefined,
  workflowDefinition: null,
  parameters: {},
  runInstance: null,
  connections: {},
  resourcePath: '',
  isReadOnly: false,
  isMonitoringView: false,
  isUnitTest: false,
  isDarkMode: false,
  hostingPlan: 'standard',
  isLocal: false,
  showChatBot: false,
  showConnectionsPanel: false,
  workflowKind: 'stateful',
  language: 'en',
  areCustomEditorsEnabled: false,
  suppressDefaultNodeSelect: false,
  hostOptions: {
    displayRuntimeInfo: true,
    maxStateHistorySize: 0,
    collapseGraphsByDefault: false,
    enableMultiVariable: true,
  },
  showPerformanceDebug: false,
  runFiles: [],
  queryCachePersist: false,
  // Local runtime defaults
  environment: 'local',
  localRuntimeWorkflow: undefined,
  localRuntimePort: 7075,
};

type WorkflowPayload = {
  workflowDefinition: LogicAppsV2.WorkflowDefinition;
  connectionReferences: ConnectionReferences;
  parameters: Record<string, WorkflowParameter>;
  runFiles: any[];
  workflowKind?: string;
};

type RunPayload = {
  runInstance: LogicAppsV2.RunInstanceDefinition;
};

type LoadRunPayload = {
  runFile: Record<string, any>;
};

export const loadWorkflow = createAsyncThunk('workflowLoadingState/loadWorkflow', async (_: unknown, thunkAPI) => {
  const currentState: RootState = thunkAPI.getState() as RootState;
  const fileName = currentState.workflowLoader.resourcePath?.split('.')[0];
  const isMonitoringView = currentState.workflowLoader.isMonitoringView;

  const runFiles = isMonitoringView && fileName ? await readJsonFiles(fileName) : [];
  const wf = await import(`../../../../../__mocks__/workflows/${fileName}.json`);
  return {
    workflowDefinition: wf.definition as LogicAppsV2.WorkflowDefinition,
    connectionReferences: wf.connections as ConnectionReferences,
    parameters: wf?.parameters ?? wf?.definition?.parameters ?? {},
    workflowKind: wf?.kind,
    runFiles,
  } as WorkflowPayload;
});

export const loadRun = createAsyncThunk('runLoadingState/loadRun', async (payload: LoadRunPayload, thunkAPI) => {
  try {
    const runInstance = payload.runFile;

    return {
      runInstance: {
        properties: runInstance.properties,
        id: runInstance.id,
        type: runInstance.type,
      },
    } as RunPayload;
  } catch {
    return thunkAPI.rejectWithValue(null);
  }
});

// Async thunk for loading workflow from local StandardRuntimeHost
// Uses the Vite middleware to read workflow.json from the filesystem
export const loadWorkflowFromRuntime = createAsyncThunk(
  'workflowLoadingState/loadWorkflowFromRuntime',
  async (workflowName: string, thunkAPI) => {
    try {
      // Read the workflow definition directly from the filesystem via Vite middleware
      const workflowResponse = await fetch(`/localWorkflows/${workflowName}/workflow.json`);
      if (!workflowResponse.ok) {
        throw new Error(`Failed to load workflow definition: ${workflowResponse.statusText}`);
      }
      const workflowFile = await workflowResponse.json();

      // The workflow.json file has the structure: { definition: {...}, kind: "..." }
      const definition = workflowFile.definition;
      const kind = workflowFile.kind || 'Stateful';

      // Try to load connections.json if it exists
      let connectionReferences: ConnectionReferences = {};
      try {
        const connectionsResponse = await fetch('/localWorkflows/connections.json');
        if (connectionsResponse.ok) {
          const connectionsData = await connectionsResponse.json();
          // Convert connections data to connection references format
          // For now, just pass through - the designer will handle it
          connectionReferences = connectionsData.managedApiConnections || {};
        }
      } catch {
        // No connections file, that's fine
      }

      return {
        workflowDefinition: definition as LogicAppsV2.WorkflowDefinition,
        connectionReferences: connectionReferences,
        parameters: workflowFile.definition?.parameters || {},
        runFiles: [],
        workflowKind: kind,
      } as WorkflowPayload;
    } catch (error) {
      console.error('Failed to load workflow from runtime:', error);
      return thunkAPI.rejectWithValue(null);
    }
  }
);

export const workflowLoadingSlice = createSlice({
  name: 'workflowLoader',
  initialState,
  reducers: {
    setAppid: (state, action: PayloadAction<string>) => {
      state.appId = action.payload;
    },
    setWorkflowName: (state, action: PayloadAction<string>) => {
      state.workflowName = action.payload;
    },
    changeRunId: (state, action: PayloadAction<string | undefined>) => {
      state.runId = action.payload;
      // set runId to history
      setStateHistory(state);
    },
    setResourcePath: (state, action: PayloadAction<string>) => {
      state.resourcePath = action.payload;
      // Set resource path to history
      setStateHistory(state);
    },
    clearWorkflowDetails: (state) => {
      state.appId = undefined;
      state.workflowName = undefined;
      state.runId = undefined;
      state.resourcePath = '';
    },
    setLanguage: (state, action: PayloadAction<string | undefined>) => {
      state.language = action.payload ?? 'en';
    },
    setReadOnly: (state, action: PayloadAction<boolean>) => {
      state.isReadOnly = action.payload;
    },
    setMonitoringView: (state, action: PayloadAction<boolean>) => {
      state.isMonitoringView = action.payload;
      if (action.payload) {
        state.isReadOnly = true;
      }
    },
    setUnitTest: (state, action: PayloadAction<boolean>) => {
      state.isUnitTest = action.payload;
      if (action.payload) {
        state.isReadOnly = true;
      }
    },
    setDarkMode: (state, action: PayloadAction<boolean>) => {
      state.isDarkMode = action.payload;
    },
    setHostingPlan: (state, action: PayloadAction<HostingPlanTypes>) => {
      state.hostingPlan = action.payload;
      state.appId = undefined;
      state.workflowName = undefined;
      state.resourcePath = '';
    },
    setIsLocalSelected: (state, action: PayloadAction<boolean>) => {
      state.isLocal = action.payload;
      state.appId = undefined;
      state.workflowName = undefined;
    },
    setIsChatBotEnabled: (state, action: PayloadAction<boolean>) => {
      state.showChatBot = action.payload;
    },
    setRunHistoryEnabled: (state, action: PayloadAction<boolean>) => {
      state.showRunHistory = action.payload;
    },
    setShowConnectionsPanel: (state, action: PayloadAction<boolean>) => {
      state.showConnectionsPanel = action.payload;
    },
    setShowEdgeDrawing: (state, action: PayloadAction<boolean>) => {
      state.showEdgeDrawing = action.payload;
    },
    loadLastWorkflow: (state) => {
      const lastWorkflow = getStateHistory() as WorkflowLoadingState;
      if (!lastWorkflow) {
        return;
      }
      // Load last workflow state object
      state.resourcePath = lastWorkflow.resourcePath;
      state.appId = lastWorkflow.appId;
      state.workflowName = lastWorkflow.workflowName;
      state.runId = lastWorkflow.runId;
      state.language = lastWorkflow.language;
      state.isLocal = lastWorkflow.isLocal;
      state.hostingPlan = lastWorkflow.hostingPlan;
      state.isDarkMode = lastWorkflow.isDarkMode;
      state.isReadOnly = lastWorkflow.isReadOnly;
      state.isMonitoringView = lastWorkflow.isMonitoringView;
      state.isUnitTest = lastWorkflow.isUnitTest;
      // Clear these state values, they get built with the other values
      state.workflowDefinition = null;
      state.runInstance = null;
      state.connections = {};
    },
    setAreCustomEditorsEnabled: (state, action: PayloadAction<boolean>) => {
      state.areCustomEditorsEnabled = action.payload;
    },
    setSuppressDefaultNodeSelect: (state, action: PayloadAction<boolean>) => {
      state.suppressDefaultNodeSelect = action.payload;
    },
    setHostOptions: (state, action: PayloadAction<Partial<WorkflowLoadingState['hostOptions']>>) => {
      state.hostOptions = { ...state.hostOptions, ...action.payload };
    },
    setShowPerformanceDebug: (state, action: PayloadAction<boolean>) => {
      state.showPerformanceDebug = action.payload;
    },
    setStringOverrides: (state, action: PayloadAction<Record<string, string> | undefined>) => {
      state.hostOptions.stringOverrides = action.payload;
    },
    setQueryCachePersist: (state, action: PayloadAction<boolean>) => {
      state.queryCachePersist = action.payload;
    },
    setEnableMultiVariable: (state, action: PayloadAction<boolean>) => {
      state.hostOptions.enableMultiVariable = action.payload;
    },
    // Local runtime specific reducers
    setEnvironment: (state, action: PayloadAction<EnvironmentType>) => {
      state.environment = action.payload;
      // Clear workflow details when switching environments
      state.workflowDefinition = null;
      state.runInstance = null;
      state.connections = {};
      state.localRuntimeWorkflow = undefined;
      state.resourcePath = '';
      state.appId = undefined;
      state.workflowName = undefined;
    },
    setLocalRuntimeWorkflow: (state, action: PayloadAction<string | undefined>) => {
      state.localRuntimeWorkflow = action.payload;
    },
    setLocalRuntimePort: (state, action: PayloadAction<number>) => {
      state.localRuntimePort = action.payload;
    },
    setIsMonitoringView: (state, action: PayloadAction<boolean>) => {
      state.isMonitoringView = action.payload;
      if (action.payload) {
        state.isReadOnly = true;
      } else {
        state.isReadOnly = false;
      }
    },
    setRunInstance: (state, action: PayloadAction<LogicAppsV2.RunInstanceDefinition | null>) => {
      state.runInstance = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(loadWorkflow.fulfilled, (state, action: PayloadAction<WorkflowPayload | null>) => {
      if (!action.payload) {
        return;
      }
      state.workflowDefinition = action.payload?.workflowDefinition;
      state.connections = action.payload?.connectionReferences ?? {};
      state.parameters = action.payload?.parameters ?? {};
      state.runFiles = action.payload?.runFiles ?? [];
      state.workflowKind = action.payload?.workflowKind ?? 'stateful';
    });
    builder.addCase(loadWorkflow.rejected, (state) => {
      state.workflowDefinition = null;
      state.parameters = {};
    });
    builder.addCase(loadRun.fulfilled, (state, action: PayloadAction<RunPayload | null>) => {
      if (!action.payload) {
        return;
      }
      state.runInstance = action.payload?.runInstance;
    });
    builder.addCase(loadRun.rejected, (state) => {
      state.runInstance = null;
    });
    // Handle loadWorkflowFromRuntime
    builder.addCase(loadWorkflowFromRuntime.fulfilled, (state, action: PayloadAction<WorkflowPayload | null>) => {
      if (!action.payload) {
        return;
      }
      state.workflowDefinition = action.payload?.workflowDefinition;
      state.connections = action.payload?.connectionReferences ?? {};
      state.parameters = action.payload?.parameters ?? {};
      state.runFiles = action.payload?.runFiles ?? [];
      state.workflowKind = action.payload?.workflowKind ?? 'stateful';
    });
    builder.addCase(loadWorkflowFromRuntime.rejected, (state) => {
      state.workflowDefinition = null;
      state.parameters = {};
    });
  },
});

export const {
  setResourcePath,
  setAppid,
  setWorkflowName,
  clearWorkflowDetails,
  setReadOnly,
  setMonitoringView,
  setUnitTest,
  setDarkMode,
  setHostingPlan,
  setIsLocalSelected,
  setIsChatBotEnabled,
  setRunHistoryEnabled,
  setShowConnectionsPanel,
  setShowEdgeDrawing,
  changeRunId,
  setLanguage,
  loadLastWorkflow,
  setAreCustomEditorsEnabled,
  setSuppressDefaultNodeSelect,
  setHostOptions,
  setShowPerformanceDebug,
  setStringOverrides,
  setQueryCachePersist,
  setEnableMultiVariable,
  // Local runtime exports
  setEnvironment,
  setLocalRuntimeWorkflow,
  setLocalRuntimePort,
  setIsMonitoringView,
  setRunInstance,
} = workflowLoadingSlice.actions;

export default workflowLoadingSlice.reducer;
