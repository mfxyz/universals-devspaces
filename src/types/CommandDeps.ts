import { SpacesLogger } from "../services/SpacesLogger";
import { SpaceCreator } from "../services/SpaceCreator";
import { StackReader } from "../services/StackReader";
import { StackRefresher } from "../services/StackRefresher";

export interface CommandDeps {
  logger: SpacesLogger;
  stackReader: StackReader;
  devSpaceCreator: SpaceCreator;
  stackRefresher: StackRefresher;
}
