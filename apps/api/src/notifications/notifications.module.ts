import { Global, Module } from '@nestjs/common';
import { NotificationsService, WhatsAppLinkProvider } from './notifications.service';

@Global()
@Module({
  providers: [WhatsAppLinkProvider, NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
