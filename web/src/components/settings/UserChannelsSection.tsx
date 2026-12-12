import { useSearchParams } from 'react-router-dom';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BindingsSection } from './BindingsSection';
import { ChannelAccountsManager } from './ChannelAccountsManager';

export function UserChannelsSection() {
  const [searchParams, setSearchParams] = useSearchParams();

  return (
    <Tabs
      value={searchParams.get('view') === 'bindings' ? 'bindings' : 'accounts'}
      onValueChange={(view) => {
        const next = new URLSearchParams(searchParams);
        if (view === 'bindings') next.set('view', 'bindings');
        else next.delete('view');
        setSearchParams(next, { replace: true });
      }}
      className="space-y-4"
    >
      <TabsList aria-label="消息渠道设置">
        <TabsTrigger value="accounts">渠道账号</TabsTrigger>
        <TabsTrigger value="bindings">已接入会话</TabsTrigger>
      </TabsList>

      <TabsContent value="accounts">
        <ChannelAccountsManager />
      </TabsContent>

      <TabsContent value="bindings">
        <BindingsSection />
      </TabsContent>
    </Tabs>
  );
}
