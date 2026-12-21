import type { SenderIdentityDeps } from "./resolve-context";
import type { HandleCommand } from "../../../../commands/handle-command";
import type { GroupService } from "../../../../database/services/GroupService/group.service";
import type { GroupSummaryConfigService } from "../../../../database/services/GroupSummaryConfigService/groupSummaryConfig.service";
import type { MessageHistoryService } from "../../../../database/services/MessageHistoryService/messageHistory.service";
import type { UserService } from "../../../../database/services/UserService/user.service";

export type UpsertServices = {
  groupService: GroupService;
  handleCommand: HandleCommand;
  userService: UserService;
  groupSummaryConfigService: GroupSummaryConfigService;
  messageHistoryService: MessageHistoryService;
  identity: SenderIdentityDeps;
};
