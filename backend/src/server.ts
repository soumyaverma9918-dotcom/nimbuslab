import { createApp } from './app';
import { ENV, validateRuntimeEnv } from './config/env';
import { getGitCommitHash } from './utils/gitCommit';

validateRuntimeEnv();

const app = createApp();

app.listen(ENV.PORT, '0.0.0.0', () => {
  console.log(
    `[NimbusLab API] Listening on 0.0.0.0:${ENV.PORT} (env=${ENV.NODE_ENV}, commit=${getGitCommitHash()})`
  );
});
