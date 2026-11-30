declare module 'dotenv' {
  const dotenv: { config(options?: { path?: string }): unknown };
  export default dotenv;
}
