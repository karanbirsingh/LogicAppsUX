import type { ReactNode } from 'react';
import { loadSubscriptionIds, loadToken } from '../../../environments/environment';
import { SettingsBox } from '../../components/settings_box';
import { useHostingPlan, useIsLocal, useQueryCachePersist, useResourcePath, useEnvironment } from '../../state/workflowLoadingSelectors';
import LogicAppsDesignerStandard from '../AzureLogicAppsDesigner/laDesignerV2';
import LogicAppsDesignerConsumption from '../AzureLogicAppsDesigner/laDesignerConsumptionV2';
import { LocalDesigner } from '../LocalDesigner/localDesignerV2';
import { LocalRuntimeDesigner } from '../LocalRuntimeDesigner/localRuntimeDesigner';
import { ReactQueryProvider } from '@microsoft/logic-apps-designer-v2';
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
