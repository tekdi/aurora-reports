/**
 * Tests for the Aurora clean-up and bug fixes in the reports service.
 * Each block names the fix it covers.
 */
import axios from 'axios';
import { TransformService } from './constants/transformation/transform-service';
import { DatabaseService } from './services/database.service';
import { UserHandler } from './handlers/user.handler';
import { CohortHandler } from './handlers/cohort.handler';
import { CohortMemberHandler } from './handlers/cohort-member.handler';
import { AttendanceHandler } from './handlers/attendance.handler';
import { AssessmentHandler } from './handlers/assessment.handler';
import { KafkaConsumerService } from './kafka/kafka-consumer';
import { ExternalApiService } from './services/external-api.service';
import cronConfig, { parseLevelMapping, DEFAULT_LEVEL_MAPPING } from './config/cron.config';

jest.mock('axios', () => {
  const instance = {
    post: jest.fn(),
    get: jest.fn(),
    interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
  };
  return { __esModule: true, default: { post: jest.fn(), create: jest.fn(() => instance) } };
});

const T = 'aaaaaaaa-0000-4000-8000-000000000001';
const U = '11111111-1111-4111-8111-111111111111';

function fakeDb(overrides: Record<string, any> = {}) {
  return {
    deleteUserById: jest.fn().mockResolvedValue({ affected: 1 }),
    deleteCohortById: jest.fn().mockResolvedValue({ affected: 1 }),
    deleteCohortMemberById: jest.fn().mockResolvedValue({ affected: 1 }),
    clearAttendanceDay: jest.fn().mockResolvedValue({ affected: 1 }),
    upsertAssessmentTracker: jest.fn().mockResolvedValue({}),
    findCohort: jest.fn(),
    ...overrides,
  } as any;
}

/** Records the arguments of a TypeORM insert ... orUpdate(...) chain. */
function fakeInsertRepo() {
  const calls: any = {};
  const qb: any = {
    insert: () => qb,
    into: () => qb,
    values: (v: any) => ((calls.values = v), qb),
    orUpdate: (overwrite: string[], target: string[]) => (
      (calls.overwrite = overwrite), (calls.target = target), qb
    ),
    execute: jest.fn().mockResolvedValue({ identifiers: [] }),
  };
  return { repo: { createQueryBuilder: () => qb }, calls };
}

function dbServiceWith(repoName: string, repo: any): DatabaseService {
  const svc = Object.create(DatabaseService.prototype);
  svc[repoName] = repo;
  svc.logger = { warn: jest.fn(), log: jest.fn(), error: jest.fn() };
  return svc;
}

describe('Client-specific clean-up', () => {
  it('has no hard-coded production URLs as defaults', () => {
    const saved = { ...process.env };
    delete process.env.MIDDLEWARE_SERVICE_BASE_URL;
    delete process.env.CONTENT_BASE_URL;
    delete process.env.ASSESSMENT_BASE_URL;
    const cfg: any = (cronConfig as any)();
    expect(cfg.externalApi.baseUrl).toBe('');
    expect(cfg.externalApi.contentBaseUrl).toBe('');
    expect(cfg.externalApi.assessmentBaseUrl).toBe('');
    expect(JSON.stringify(cfg)).not.toMatch(/https?:\/\//);
    process.env = saved;
  });

  it('skips the search call when the gateway URL is not set', async () => {
    const svc = new ExternalApiService({
      get: () => ({ externalApi: { baseUrl: '', endpoint: 'action/composite/v3/search', timeout: 1000 }, levelMapping: { channels: {}, frameworks: {} } }),
    } as any);
    await expect(svc.testConnection()).resolves.toBe(false);
  });

  it('fills Level1-4 from CONTENT_LEVEL_MAPPING, not from hard-coded channel names', () => {
    const mapping = parseLevelMapping(
      JSON.stringify({ channels: { 'demo-channel': ['se_domains', null, 'se_subjects'] }, frameworks: {} }),
    );
    const svc = new ExternalApiService({
      get: () => ({ externalApi: { baseUrl: 'http://gw', timeout: 1000 }, levelMapping: mapping }),
    } as any);
    expect(
      svc.mapCourseLevelsByChannel({ channel: 'demo-channel', se_domains: ['Math'], se_subjects: 'Algebra' }),
    ).toEqual({ level1: ['Math'], level2: null, level3: ['Algebra'], level4: null });
    // A custom mapping replaces the default, so SCP is not mapped here
    expect(svc.mapCourseLevelsByChannel({ channel: 'scp-channel', se_gradeLevels: ['8'] })).toEqual({
      level1: null, level2: null, level3: null, level4: null,
    });
  });

  it('maps SCP content by default when CONTENT_LEVEL_MAPPING is empty', () => {
    const svc = new ExternalApiService({
      get: () => ({ externalApi: { baseUrl: 'http://gw', timeout: 1000 }, levelMapping: parseLevelMapping('') }),
    } as any);
    expect(
      svc.mapCourseLevelsByChannel({ channel: 'scp-channel', se_gradeLevels: ['8'], se_boards: 'State', se_mediums: ['Hindi'], se_subjects: ['Maths'] }),
    ).toEqual({ level1: ['8'], level2: ['State'], level3: ['Hindi'], level4: ['Maths'] });
    expect(
      svc.mapQuestionSetLevelsByFramework({ framework: 'scp-framework', gradeLevel: ['8'], board: ['State'], medium: ['Hindi'], subject: ['Maths'] }),
    ).toEqual({ level1: ['8'], level2: ['State'], level3: ['Hindi'], level4: ['Maths'] });
    // removed programmes stay unmapped
    expect(svc.mapCourseLevelsByChannel({ channel: 'pos-channel', se_domains: ['x'] }).level1).toBeNull();
  });

  it('falls back to the default mapping on invalid CONTENT_LEVEL_MAPPING JSON', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(parseLevelMapping('{not json')).toEqual(DEFAULT_LEVEL_MAPPING);
  });

  it('no longer maps hard-coded field UUIDs (ERP, manager, learning mode)', async () => {
    const t = new TransformService(fakeDb());
    const out: any = await t.transformUserData({
      userId: U,
      customFields: [
        { fieldId: '93de5cc5-9437-4ca7-95f3-3b2f31b24093', selectedValues: ['ERP-1'] },
        { fieldId: '7b43db0a-f4c3-4c77-919f-622509ca7add', selectedValues: ['online'] },
      ],
    } as any);
    expect(out.erpUserId).toBeUndefined();
    expect(out.preferredModeOfLearning).toBeUndefined();
    expect(out.isManager).toBeUndefined();
  });

  it('keeps the cohort type as sent (no RemoteCenter/RegularCenter renaming)', async () => {
    const db = fakeDb();
    const t = new TransformService(db);
    const out = await t.transformCohortData({
      cohortId: 'c1', tenantId: T, name: 'Centre', type: 'COHORT',
      customFields: [{ fieldId: '000a7469-2721-4c7b-8180-52812a0f6fe7', selectedValues: [{ value: 'remote' }] }],
    });
    expect(out.type).toBe('COHORT');
    const batch = await t.transformCohortData({ cohortId: 'b1', tenantId: T, type: 'BATCH', parentId: 'c1' });
    expect(batch.type).toBe('BATCH');
    expect(db.findCohort).not.toHaveBeenCalled();
  });
});

describe('Fix: partial updates keep stored fields', () => {
  it('leaves columns unchanged when the event does not carry the field', async () => {
    const t = new TransformService(fakeDb());
    const out: any = await t.transformUserData({
      userId: U,
      customFields: [{ label: 'STATE', selectedValues: [{ id: '27', value: 'Maharashtra' }] }],
    } as any);
    expect(out.stateId).toBe('27');
    expect(out.districtId).toBeUndefined();
    expect(out.userGuardianName).toBeUndefined();
    expect(out.status).toBeUndefined();
  });

  it('clears a column when the field is sent with no value', async () => {
    const t = new TransformService(fakeDb());
    const out: any = await t.transformUserData({
      userId: U,
      customFields: [{ label: 'DISTRICT', selectedValues: [] }],
    } as any);
    expect(out.districtId).toBeNull();
  });

  it('leaves all custom-field columns unchanged when customFields is absent', async () => {
    const t = new TransformService(fakeDb());
    const out: any = await t.transformUserData({ userId: U, email: 'a@b.c' } as any);
    expect(out.email).toBe('a@b.c');
    expect(out.stateId).toBeUndefined();
    expect(out.userOwnPhoneCheck).toBeUndefined();
  });
});

describe('Fix: delete events delete by ID only', () => {
  it('USER_DELETED uses only userId (payload also has deletedAt)', async () => {
    const db = fakeDb();
    await new UserHandler(db, {} as any).handleUserDelete({ userId: U, deletedAt: 'x' } as any);
    expect(db.deleteUserById).toHaveBeenCalledWith(U);
  });

  it('COHORT_DELETED uses only cohortId and skips when it is missing', async () => {
    const db = fakeDb();
    const h = new CohortHandler(db, {} as any);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await h.handleCohortDelete({ cohortId: 'c1', deletedAt: 'x' });
    await h.handleCohortDelete({ deletedAt: 'x' });
    expect(db.deleteCohortById).toHaveBeenCalledTimes(1);
    expect(db.deleteCohortById).toHaveBeenCalledWith('c1');
  });

  it('ATTENDANCE_DELETED clears one day and never deletes whole rows', async () => {
    const db = fakeDb();
    const h = new AttendanceHandler(db, new TransformService(db));
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await h.handleAttendanceDelete({ userId: U, tenantId: T }); // no date -> skipped
    expect(db.clearAttendanceDay).not.toHaveBeenCalled();
    await h.handleAttendanceDelete({
      userId: U, tenantId: T, contextId: 'c1', attendanceDate: '2026-03-05', context: 'cohort',
    });
    expect(db.clearAttendanceDay).toHaveBeenCalledWith(
      expect.objectContaining({ userId: U, tenantId: T, contextId: 'c1', year: 2026, month: 3 }),
      'day05',
    );
  });
});

describe('Fix: COHORT_MEMBER_DELETED is handled', () => {
  it('deletes the membership row by cohortMembershipId', async () => {
    const db = fakeDb();
    await new CohortMemberHandler(db).handleCohortMemberDelete({ cohortMembershipId: 'm1', deletedAt: 'x' });
    expect(db.deleteCohortMemberById).toHaveBeenCalledWith('m1');
  });

  it('is routed by the Kafka consumer', async () => {
    const consumer: any = Object.create(KafkaConsumerService.prototype);
    consumer.cohortMemberHandler = { handleCohortMemberDelete: jest.fn() };
    consumer.logger = { warn: jest.fn(), log: jest.fn() };
    await consumer.handleUserEvent('COHORT_MEMBER_DELETED', { cohortMembershipId: 'm1' });
    expect(consumer.cohortMemberHandler.handleCohortMemberDelete).toHaveBeenCalled();
  });
});

describe('Fix: Sunbird topics work with any environment prefix', () => {
  const consumer: any = Object.create(KafkaConsumerService.prototype);
  it.each([
    ['dev.knowlg.learning.graph.events', 'knowlg.learning.graph.events'],
    ['qa.knowlg.learning.graph.events', 'knowlg.learning.graph.events'],
    ['prod.assessment.publish.request', 'assessment.publish.request'],
    ['knowlg.content.postpublish.request', 'knowlg.content.postpublish.request'],
    ['project-sync-topic', 'project-sync-topic'],
  ])('%s -> %s', (topic, expected) => {
    expect(consumer.normalizeSunbirdTopic(topic)).toBe(expected);
  });
});

describe('Fix: upserts use database column names', () => {
  it('attendance: day column "05" and the month key', async () => {
    const { repo, calls } = fakeInsertRepo();
    const svc = dbServiceWith('attendanceTrackerRepo', repo);
    await svc.upsertAttendanceTracker({ tenantId: T, userId: U, year: 2026, month: 3 }, 'day05', 'present');
    expect(calls.overwrite).toEqual(['05']);
    expect(calls.target).toEqual(['TenantID', 'UserID', 'Year', 'Month', 'ContextID']);
  });

  it('attendance: rejects an invalid day column', async () => {
    const { repo } = fakeInsertRepo();
    const svc = dbServiceWith('attendanceTrackerRepo', repo);
    await expect(svc.upsertAttendanceTracker({}, 'day32', 'x')).rejects.toThrow('Invalid attendance day column');
  });

  it('course tracker: key is user + course + tenant; only sent columns are overwritten', async () => {
    const { repo, calls } = fakeInsertRepo();
    const svc = dbServiceWith('courseTrackerRepo', repo);
    await svc.upsertCourseTracker({ userId: U, courseId: 'do_1', tenantId: T, courseTrackingStatus: 'completed', certificateId: 'cert-1' });
    expect(calls.target).toEqual(['UserID', 'CourseID', 'TenantID']);
    expect(calls.overwrite).toEqual(['CourseTrackingStatus', 'CertificateID']);
  });

  it('content tracker: conflict on the primary key, no course -> empty CourseID', async () => {
    const { repo, calls } = fakeInsertRepo();
    const svc = dbServiceWith('contentTrackerRepo', repo);
    await svc.upsertContentTracker({ userId: U, contentId: 'do_2', tenantId: T, contentTrackingStatus: 'completed' });
    expect(calls.target).toEqual(['UserID', 'ContentID', 'TenantID', 'CourseID']);
    expect(calls.values.courseId).toBe('');
    expect(calls.overwrite).toEqual(['ContentTrackingStatus', 'UpdatedAt']);
  });

  it('assessment: conflict on AssesTrackingID with real column names', async () => {
    const { repo, calls } = fakeInsertRepo();
    const svc = dbServiceWith('assessmentTrackerRepo', repo);
    await svc.upsertAssessmentTracker({ assessTrackingId: 'a1', totalScore: 5, totalMaxScore: 10 });
    expect(calls.target).toEqual(['AssesTrackingID']);
    expect(calls.overwrite).toEqual(['TotalMaxScore', 'TotalScore']);
  });
});

describe('Fix: assessments', () => {
  beforeEach(() => {
    process.env.MIDDLEWARE_SERVICE_BASE_URL = 'http://gateway/';
    (axios.post as jest.Mock).mockReset();
  });

  it('looks up the assessment itself (contentId), not the course', async () => {
    (axios.post as jest.Mock).mockResolvedValue({
      data: { result: { QuestionSet: [{ name: 'Unit test 1', assessmentType: 'posttest' }] } },
    });
    const db = fakeDb();
    const h = new AssessmentHandler(db, new TransformService(db));
    await h.handleAssessmentUpsert({
      assessmentTrackingId: 'a1', userId: U, tenantId: T, courseId: 'do_course', contentId: 'do_qs',
      totalMaxScore: 10, totalScore: 7, timeSpent: 30, assessmentSummary: [],
    } as any);
    const body = (axios.post as jest.Mock).mock.calls[0][1];
    expect(body.request.filters.identifier).toEqual(['do_qs']);
    expect(db.upsertAssessmentTracker).toHaveBeenCalledWith(
      expect.objectContaining({ assessmentId: 'do_qs', courseId: 'do_course', assessmentName: 'Unit test 1' }),
    );
  });

  it('stores standalone assessments with an empty CourseID', async () => {
    const t = new TransformService(fakeDb());
    const { assessmentData } = await t.transformAssessmentTrackerData({
      assessmentTrackingId: 'a2', userId: U, tenantId: T, contentId: 'do_qs',
      totalMaxScore: 10, totalScore: 7, timeSpent: 30, assessmentSummary: [],
    } as any);
    expect(assessmentData.courseId).toBeNull();
    expect(assessmentData.assessmentId).toBe('do_qs');
  });
});

describe('Fix: project task dates', () => {
  const t = new TransformService(fakeDb());
  beforeAll(() => jest.spyOn(console, 'log').mockImplementation(() => undefined));

  it.each([
    ['2025-01-05', 2025, 0, 5],
    ['2025-01-05T10:00:00.000Z', 2025, 0, 5],
    ['05-01-2025', 2025, 0, 5],
  ])('parses %s correctly', async (value, year, month, day) => {
    const [task] = await t.transformProjectTaskUpdateData({
      solutionId: 's1',
      tasks: [{ referenceId: 'r1', name: 'Task', startDate: value }],
    });
    const d = task.StartDate as Date;
    expect(d.getUTCFullYear() === year || d.getFullYear() === year).toBe(true);
    expect(d.getMonth()).toBe(month);
    expect(d.getDate()).toBe(day);
  });
});
