import './shell/page-entry';
import { fail } from './fail';
import { startMembersPage } from './members';
import './select-menu';

void startMembersPage().catch(fail);
