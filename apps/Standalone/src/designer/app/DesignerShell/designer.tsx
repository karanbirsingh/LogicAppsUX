import type { ReactNode } from 'react';
import { loadSubscriptionIds, loadToken } from '../../../environments/environment';
import { SettingsBox } from '../../components/settings_box';
import { useHostingPlan, useIsLocal, useQueryCachePersist, useResourcePath, useEnvironment } from '../../state/workflowLoadingSelectors';
import LogicAppsDesignerStandard from '../AzureLogicAppsDesigner/laDesigner';
import LogicAppsDesignerConsumption from '../AzureLogicAppsDesigner/laDesignerConsumption';
import { LocalDesigner } from '../LocalDesigner/localDesigner';
import { LocalRuntimeDesigner } from '../LocalRuntimeDesigner/localRuntimeDesigner';
import { ReactQueryProvider } from '@microsoft/logic-apps-designer';
import { useQuery } from '@tanstack/react-query';

const LoadWhenArmTokenIsLoaded = ({ children }: { children: ReactNode }) => {
  const { isLoading } = useQuery(['armToken'], loadToken);
  useQuery(['subcriptionIds'], loadSubscriptionIds);
  return isLoading ? null : <>{children}</>;
};
export const DesignerWrapper = () => {
  const resourcePath = useResourcePath();
  const isLocal = useIsLocal();
  const hostingPlan = useHostingPlan();
  const queryCachePersist = useQueryCachePersist();
  const currentEnvironment = useEnvironment();

  const renderDesigner = () => {
    // Check for Local Runtime mode first
    if (currentEnvironment === 'localRuntime') {
      return <LocalRuntimeDesigner />;
    }

    // Then check for local mock mode
    if (isLocal) {
      return <LocalDesigner />;
    }

    // Azure mode - needs resourcePath
    if (resourcePath) {
      return hostingPlan === 'consumption' ? <LogicAppsDesignerConsumption /> : <LogicAppsDesignerStandard />;
    }

    return null;
  };

  return (
    <ReactQueryProvider persistEnabled={queryCachePersist}>
      <LoadWhenArmTokenIsLoaded>
        <div style={{ height: '100vh' }}>
          <SettingsBox />
          {renderDesigner()}
        </div>
      </LoadWhenArmTokenIsLoaded>
    </ReactQueryProvider>
  );
};
