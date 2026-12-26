import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Columns the service already writes but the existing reporting database lacks,
 * so those writes failed:
 * - AssessmentTracker."evaluatedBy" (who evaluated the assessment)
 * - Course.level1-level4 (framework levels, see CONTENT_LEVEL_MAPPING)
 * - QuestionSet.status
 *
 * Also makes AssessmentTracker."CourseID" optional, so assessments taken
 * outside a course can be stored.
 *
 * Safe to run on an existing database: columns are added only if missing.
 */
export class AddMissingReportColumns1797552000001 implements MigrationInterface {
  name = 'AddMissingReportColumns1797552000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE public."AssessmentTracker" ADD COLUMN IF NOT EXISTS "evaluatedBy" character varying(100)`,
    );
    await queryRunner.query(
      `ALTER TABLE public."AssessmentTracker" ALTER COLUMN "CourseID" DROP NOT NULL`,
    );
    for (const level of ['level1', 'level2', 'level3', 'level4']) {
      await queryRunner.query(
        `ALTER TABLE public."Course" ADD COLUMN IF NOT EXISTS ${level} text[]`,
      );
    }
    await queryRunner.query(
      `ALTER TABLE public."QuestionSet" ADD COLUMN IF NOT EXISTS status character varying(100)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE public."QuestionSet" DROP COLUMN IF EXISTS status`);
    for (const level of ['level4', 'level3', 'level2', 'level1']) {
      await queryRunner.query(`ALTER TABLE public."Course" DROP COLUMN IF EXISTS ${level}`);
    }
    // CourseID stays nullable: rows without a course may exist by now.
    await queryRunner.query(`ALTER TABLE public."AssessmentTracker" DROP COLUMN IF EXISTS "evaluatedBy"`);
  }
}
