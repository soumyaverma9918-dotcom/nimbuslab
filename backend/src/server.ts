import { createApp } from './app';
import { ENV, validateRuntimeEnv } from './config/env';
import { getGitCommitHash } from './utils/gitCommit';

validateRuntimeEnv();

const app = createApp();

app.listen(ENV.PORT, () => {
  console.log(
    `[NimbusLab API] Listening on port ${ENV.PORT} (env=${ENV.NODE_ENV}, commit=${getGitCommitHash()})`
  );
});
