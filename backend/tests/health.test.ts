import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

const app = createApp();

describe('REST API health, config & auth guards', () => {
  it('GET /health returns roll_no, problem: 1, and git commit hash', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.roll_no).toBe('2500320101176');
    expect(res.body.problem).toBe(1);
    expect(typeof res.body.commit).toBe('string');
    expect(res.body.commit.length).toBeGreaterThan(0);
  });

  it('GET /api/config returns centralized PDF system parameters', async () => {
    const res = await request(app).get('/api/config');
    expect(res.status).toBe(200);
    expect(res.body.physicalHostCount).toBe(4);
    expect(res.body.physicalCpuPerHost).toBe(16);
    expect(res.body.physicalRamPerHostGb).toBe(32);
    expect(res.body.cpuOvercommitRatio).toBe(1.5);
    expect(res.body.virtualCpuPerHost).toBe(24);
    expect(res.body.allowRamOvercommit).toBe(false);
    expect(res.body.cpuCostPerVcpuHour).toBe(3);
    expect(res.body.ramCostPerGbHour).toBe(0.5);
    expect(res.body.osImages.length).toBeGreaterThanOrEqual(4);
  });

  it('blocks unauthenticated requests to protected endpoints', async () => {
    const hostsRes = await request(app).get('/api/hosts');
    expect(hostsRes.status).toBe(401);

    const vmRes = await request(app).post('/api/vms').send({
      name: 'unauthorized',
      vcpu: 2,
      ramGb: 4,
      osImageId: 'ubuntu-24.04-lts',
    });
    expect(vmRes.status).toBe(401);

    const billRes = await request(app).get('/api/tenants/00000000-0000-0000-0000-000000000000/bill');
    expect(billRes.status).toBe(401);
  });
});
