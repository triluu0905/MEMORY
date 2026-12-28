import '../shell/page-entry';
import { fail } from '../lib/fail';
import { startSettingsPage } from './settings-page';
import '../ui/select-menu';

void startSettingsPage().catch(fail);
