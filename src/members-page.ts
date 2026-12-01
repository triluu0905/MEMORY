import './shell/page-entry';
import { fail } from './fail';
import { startMembersPage } from './members';

void startMembersPage().catch(fail);
