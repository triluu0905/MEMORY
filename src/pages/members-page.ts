import '../shell/page-entry';
import { fail } from '../lib/fail';
import { startMembersPage } from '../access/members';
import '../ui/select-menu';

void startMembersPage().catch(fail);
