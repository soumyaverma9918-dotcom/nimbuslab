import { Router } from 'express';
import { ENV } from '../config/env';
import { SYSTEM_CONFIG } from '../config/system.config';
import { getGitCommitHash } from '../utils/gitCommit';

const router = Router();

/**
 * Mandatory Hackathon health check endpoint (PDF Page 2):
 * Returns JSON: { "roll_no": "...", "problem": 1, "commit": "..." }
 */
router.get('/health', (_req, res) => {
  res.status(200).json({
    roll_no: ENV.STUDENT_ROLL_NO,
    problem: SYSTEM_CONFIG.PROBLEM_NUMBER,
    commit: getGitCommitHash(),
  });
});

export default router;
