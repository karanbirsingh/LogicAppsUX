import { environment } from '../../../environments/environment';
import { getStateHistory } from '../../state/historyHelpers';
import type { AppDispatch } from '../../state/store';
import { useIsLocal, useHostingPlan, useResourcePath, useEnvironment, useLocalRuntimePort } from '../../state/workflowLoadingSelectors';
import {
  type HostingPlanTypes,
  loadLastWorkflow,
  setHostingPlan,
  setIsLocalSelected,
  setEnvironment,
  setLocalRuntimePort,
} from '../../state/workflowLoadingSlice';
import { ChoiceGroup, IconButton, SpinButton, Label } from '@fluentui/react';
import { useEffect, useMemo } from 'react';
import { useDispatch } from 'react-redux';

const SourceSettings = ({
  showEnvironment = true,
  showHistoryButton = true,
  showHybridPlan = true,
}: { showEnvironment?: boolean; showHistoryButton?: boolean; showHybridPlan?: boolean }) => {
  const isLocal = useIsLocal();
  const hostingPlan = useHostingPlan();
  const currentEnvironment = useEnvironment();
  const localRuntimePort = useLocalRuntimePort();
  const dispatch = useDispatch<AppDispatch>();

  const resourcePath = useResourcePath();
  const stateHistory = useMemo(() => getStateHistory(), []);

  const armToken = environment.armToken;
  useEffect(() => {
    if (!armToken && showEnvironment) {
      dispatch(setIsLocalSelected(true));
    }
  }, [armToken, dispatch, showEnvironment]);
  const planOptions = [
    { key: 'standard', text: 'Standard' },
    { key: 'consumption', text: 'Consumption' },
  ];
  if (showHybridPlan) {
    planOptions.push({ key: 'hybrid', text: 'Hybrid' });
  }

  const handleEnvironmentChange = (_: any, option?: { key: string }) => {
    if (!option) {
      return;
    }

    if (option.key === 'localRuntime') {
      dispatch(setEnvironment('localRuntime'));
      dispatch(setIsLocalSelected(false));
    } else if (option.key === 'local') {
      dispatch(setEnvironment('local'));
      dispatch(setIsLocalSelected(true));
    } else {
      dispatch(setEnvironment('azure'));
      dispatch(setIsLocalSelected(false));
    }
  };

  const handlePortChange = (_: any, newValue?: string) => {
    if (newValue) {
      const port = Number.parseInt(newValue, 10);
      if (!Number.isNaN(port) && port > 0 && port <= 65535) {
        dispatch(setLocalRuntimePort(port));
      }
    }
  };

  // Determine selected environment key
  const getSelectedEnvironmentKey = () => {
    if (currentEnvironment === 'localRuntime') {
      return 'localRuntime';
    }
    if (isLocal) {
      return 'local';
    }
    return 'azure';
  };

  return (
    <div style={{ display: 'flex', gap: '24px' }}>
      {showEnvironment ? (
        <ChoiceGroup
          label="Environment"
          options={[
            { key: 'azure', text: 'Azure', disabled: !armToken },
            { key: 'local', text: 'Local (Mock)' },
            { key: 'localRuntime', text: 'Local Runtime' },
          ]}
          onChange={handleEnvironmentChange}
          selectedKey={getSelectedEnvironmentKey()}
        />
      ) : null}
      {currentEnvironment === 'localRuntime' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <Label>Runtime Port</Label>
          <SpinButton
            value={String(localRuntimePort)}
            min={1}
            max={65535}
            step={1}
            onChange={handlePortChange}
            incrementButtonAriaLabel="Increase port"
            decrementButtonAriaLabel="Decrease port"
            styles={{ root: { width: 100 } }}
          />
        </div>
      )}
      {currentEnvironment !== 'localRuntime' && (
        <ChoiceGroup
          label="Plan"
          options={planOptions}
          onChange={(_, option) => dispatch(setHostingPlan((option?.key as HostingPlanTypes) || 'standard'))}
          selectedKey={hostingPlan}
        />
      )}
      {/* History Button to load last loaded workflow */}
      {showHistoryButton && !resourcePath && stateHistory ? (
        <IconButton iconProps={{ iconName: 'History' }} title="History" ariaLabel="History" onClick={() => dispatch(loadLastWorkflow())} />
      ) : null}
    </div>
  );
};

export default SourceSettings;
