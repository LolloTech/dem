export interface GummyProjectConfig {
  entities?: Function[];
  register?: () => void | Promise<void>;
}
