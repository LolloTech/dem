export interface DemProjectConfig {
  entities?: Function[];
  register?: () => void | Promise<void>;
}
