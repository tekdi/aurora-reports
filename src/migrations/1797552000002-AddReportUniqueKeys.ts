import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Unique keys the "insert or update" (ON CONFLICT) writes rely on:
 * - AttendanceTracker: one row per tenant + user + year + month + context ID.
 *   NULLS NOT DISTINCT (PostgreSQL 15+) so rows without a context ID also match.
 * - CourseTracker: one row per user + course + tenant.
 *
 * If a table already has duplicate rows the key cannot be created. In that case the
 * migration does NOT fail: it logs a warning with the number of duplicates and skips
 * that key. The service then keeps working through its slower find-then-save path.
 * Remove the duplicates and run the migrations again to add the key.
 */
export class AddReportUniqueKeys1797552000002 implements MigrationInterface {
  name = 'AddReportUniqueKeys1797552000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE dup bigint;
      BEGIN
        SELECT count(*) INTO dup FROM (
          SELECT 1 FROM public."AttendanceTracker"
          GROUP BY "TenantID", "UserID", "Year", "Month", "ContextID"
          HAVING count(*) > 1
        ) d;
        IF dup > 0 THEN
          RAISE WARNING 'AttendanceTracker has % duplicate month rows; unique key UQ_AttendanceTracker_month not created', dup;
        ELSE
          CREATE UNIQUE INDEX IF NOT EXISTS "UQ_AttendanceTracker_month"
            ON public."AttendanceTracker" ("TenantID", "UserID", "Year", "Month", "ContextID")
            NULLS NOT DISTINCT;
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$
      DECLARE dup bigint;
      BEGIN
        SELECT count(*) INTO dup FROM (
          SELECT 1 FROM public."CourseTracker"
          GROUP BY "UserID", "CourseID", "TenantID"
          HAVING count(*) > 1
        ) d;
        IF dup > 0 THEN
          RAISE WARNING 'CourseTracker has % duplicate user/course/tenant rows; unique key UQ_CourseTracker_user_course_tenant not created', dup;
        ELSE
          CREATE UNIQUE INDEX IF NOT EXISTS "UQ_CourseTracker_user_course_tenant"
            ON public."CourseTracker" ("UserID", "CourseID", "TenantID");
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS public."UQ_CourseTracker_user_course_tenant"`);
    await queryRunner.query(`DROP INDEX IF EXISTS public."UQ_AttendanceTracker_month"`);
  }
}
