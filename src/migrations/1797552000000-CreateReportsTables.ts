import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Creates the reports database schema, matching the existing dev reporting database
 * (the QA reporting database is an older design that the current code does not use).
 *
 * Only the 19 tables the service writes are created. Not copied because nothing in
 * the code uses them: UserProfileReport, CohortSummaryReport, CourseShell,
 * eventdetails and state (older report tables), and the registered-but-unused
 * entities dailyattendancereport, EventDetails and EventRepetition.
 *
 * Every statement only creates what is missing, so running this against an
 * existing installation changes nothing and just records the migration.
 */
export class CreateReportsTables1797552000000 implements MigrationInterface {
  name = 'CreateReportsTables1797552000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE SEQUENCE IF NOT EXISTS public."AttendanceTracker_ATNDID_seq"
          AS integer
          START WITH 1
          INCREMENT BY 1
          NO MINVALUE
          NO MAXVALUE
          CACHE 1;
    `);
    await queryRunner.query(`
      CREATE SEQUENCE IF NOT EXISTS public."Events_id_seq"
          AS integer
          START WITH 1
          INCREMENT BY 1
          NO MINVALUE
          NO MAXVALUE
          CACHE 1;
    `);
    await queryRunner.query(`
      CREATE SEQUENCE IF NOT EXISTS public."RegistrationTracker_REGID_seq"
          START WITH 1
          INCREMENT BY 1
          NO MINVALUE
          NO MAXVALUE
          CACHE 1;
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."AssessmentTracker" (
          "AssesTrackingID" uuid NOT NULL,
          "AssessmentID" text NOT NULL,
          "CourseID" text NOT NULL,
          "AssessmentName" text,
          "UserID" uuid NOT NULL,
          "TenantID" uuid,
          "TotalMaxScore" numeric(10,2) NOT NULL,
          "TotalScore" numeric(10,2) NOT NULL,
          "TimeSpent" integer DEFAULT 0,
          "AssessmentSummary" text,
          "NumOfAttempt" integer DEFAULT 0,
          "AssessmentType" character varying(50) NOT NULL,
          "AttemptID" character varying(255)
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."AttendanceTracker" (
          "ATNDID" integer NOT NULL,
          "TenantID" uuid NOT NULL,
          "Context" text,
          "ContextID" uuid,
          "UserID" uuid NOT NULL,
          "Year" integer NOT NULL,
          "Month" integer NOT NULL,
          "01" text,
          "02" text,
          "03" text,
          "04" text,
          "05" text,
          "06" text,
          "07" text,
          "08" text,
          "09" text,
          "10" text,
          "11" text,
          "12" text,
          "13" text,
          "14" text,
          "15" text,
          "16" text,
          "17" text,
          "18" text,
          "19" text,
          "20" text,
          "21" text,
          "22" text,
          "23" text,
          "24" text,
          "25" text,
          "26" text,
          "27" text,
          "28" text,
          "29" text,
          "30" text,
          "31" text
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."Cohort" (
          "CohortID" uuid NOT NULL,
          "TenantID" uuid,
          "CohortName" text,
          "CreatedOn" timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
          "ParentID" uuid,
          "Type" text,
          "CoStateID" numeric,
          "CoDistrictID" numeric,
          "CoBlockID" numeric,
          "CoVillageID" numeric,
          "CoBoard" text,
          "CoSubject" text,
          "CoGrade" text,
          "CoMedium" text,
          "CoIndustry" text,
          "CoGoogleMapLink" text,
          "Status" text DEFAULT 'active'::text,
          "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
          CONSTRAINT "Cohort_Status_check" CHECK (("Status" = ANY (ARRAY['active'::text, 'inactive'::text, 'archived'::text])))
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."CohortAcYr_Mapping" (
          "CohortAcYrMappingID" uuid NOT NULL,
          "AcYrID" uuid NOT NULL,
          "CohortID" uuid NOT NULL,
          "TenantID" uuid
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."CohortMember" (
          "CohortMemberID" uuid NOT NULL,
          "CohortID" uuid NOT NULL,
          "UserID" uuid NOT NULL,
          "MemberStatus" character varying(50),
          "AcademicYearID" uuid NOT NULL,
          "CreatedAt" timestamp with time zone DEFAULT now() NOT NULL,
          "UpdatedAt" timestamp with time zone DEFAULT now() NOT NULL,
          "Subject" text[],
          "Fees" text[],
          "Registration" text[],
          "Board" text[],
          "StatusReason" character varying(255)
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."Content" (
          identifier character varying(255) NOT NULL,
          name text,
          author character varying(255),
          "primaryCategory" character varying(255),
          channel character varying(255),
          status character varying(100),
          "contentType" character varying(100),
          "contentLanguage" text,
          domains text,
          subdomains text,
          subjects text,
          "targetAgeGroup" text,
          audience text,
          program text,
          keywords text,
          description text,
          "createdBy" character varying(255),
          "lastPublishedOn" timestamp without time zone,
          "createdOn" timestamp without time zone,
          created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
          updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."ContentTracker" (
          "ContentTrackerID" uuid NOT NULL,
          "UserID" uuid NOT NULL,
          "TenantID" uuid NOT NULL,
          "ContentID" character varying(255) NOT NULL,
          "CourseID" character varying(255) NOT NULL,
          "ContentName" character varying(255) NOT NULL,
          "ContentTrackingStatus" character varying(50) NOT NULL,
          "TimeSpent" numeric DEFAULT 0,
          "CreatedAt" timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
          "UpdatedAt" timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
          "UnitID" character varying(255)
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."Course" (
          identifier character varying(255) NOT NULL,
          name text,
          author character varying(255),
          primaryuser character varying(255),
          se_domains text,
          contentlanguage character varying(100),
          status character varying(100),
          targetagegroup character varying(100),
          se_subdomains text,
          childnodes text,
          keywords text,
          channel character varying(255),
          lastpublishedon timestamp without time zone,
          createdby character varying(255),
          program character varying(255),
          audience character varying(255),
          se_subjects text,
          description text,
          created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
          updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."CourseTracker" (
          "CourseTrackerID" uuid DEFAULT gen_random_uuid() NOT NULL,
          "UserID" uuid NOT NULL,
          "TenantID" uuid NOT NULL,
          "CourseID" text NOT NULL,
          "CourseName" character varying(255) NOT NULL,
          "CourseTrackingStatus" character varying(50) NOT NULL,
          "CertificateID" uuid,
          "CourseTrackingStartDate" timestamp without time zone,
          "CourseTrackingEndDate" timestamp without time zone
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."Events" (
          id integer NOT NULL,
          title character varying(255),
          "shortDescription" text,
          "eventType" character varying(100),
          "isRestricted" boolean DEFAULT false,
          location character varying(255),
          longitude numeric(10,7),
          latitude numeric(10,7),
          "onlineProvider" character varying(100),
          "maxAttendees" integer,
          recordings jsonb,
          status character varying(50),
          description text,
          "createdAt" timestamp without time zone DEFAULT now(),
          "updatedAt" timestamp without time zone DEFAULT now(),
          "meetingDetails" jsonb,
          "createdBy" character varying(100),
          "updatedBy" character varying(100),
          "idealTime" character varying(50),
          metadata jsonb,
          attendees jsonb,
          "eventId" character varying(100),
          "startDateTime" timestamp without time zone,
          "endDateTime" timestamp without time zone,
          "onlineDetails" jsonb,
          "autoEnroll" boolean DEFAULT false,
          "registrationStartDate" timestamp with time zone,
          "registrationEndDate" timestamp with time zone,
          extra jsonb,
          "eventRepetitionId" character varying(100)
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."Project" (
          "ProjectId" text NOT NULL,
          "ProjectName" character varying(200) NOT NULL,
          "Board" character varying(100),
          "Medium" character varying(100),
          "Subject" character varying(100),
          "Grade" character varying(100),
          "Type" character varying(100),
          "School" character varying(100),
          "StartDate" date,
          "EndDate" date,
          "CreatedBy" uuid,
          "TenantId" uuid,
          "AcademicYear" character varying(20),
          "CreatedAt" timestamp without time zone DEFAULT now()
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."ProjectTask" (
          "ProjectTaskId" text NOT NULL,
          "ProjectId" text NOT NULL,
          "TaskName" character varying(200) NOT NULL,
          "ParentId" text,
          "StartDate" date,
          "EndDate" date,
          "LearningResource" jsonb,
          "CreatedBy" uuid,
          "UpdatedBy" uuid,
          "CreatedAt" timestamp without time zone DEFAULT now(),
          "UpdatedAt" timestamp without time zone DEFAULT now()
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."ProjectTaskTracking" (
          "ProjectTaskTrackingId" text NOT NULL,
          "ProjectId" text NOT NULL,
          "ProjectTaskId" text NOT NULL,
          "CreatedBy" uuid,
          "CohortId" uuid,
          "CreatedAt" timestamp without time zone DEFAULT now(),
          "UpdatedBy" uuid,
          "UpdatedAt" timestamp without time zone DEFAULT now()
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."QuestionSet" (
          identifier character varying(255) NOT NULL,
          name text,
          child_nodes text,
          created_on timestamp without time zone,
          program text,
          assessment_type character varying(255),
          content_language character varying(100),
          domain text,
          sub_domain text,
          subject text,
          created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
          updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
          level1 text[],
          level2 text[],
          level3 text[],
          level4 text[]
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."RegistrationTracker" (
          "UserID" uuid NOT NULL,
          "RoleID" uuid NOT NULL,
          "TenantID" uuid,
          "PlatformRegnDate" timestamp with time zone,
          "TenantRegnDate" timestamp with time zone,
          "REGID" bigint NOT NULL,
          status character varying(50) DEFAULT 'active'::character varying NOT NULL,
          "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
          "Reason" text
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."SurveyList" (
          "SurveyID" uuid NOT NULL,
          "SurveyName" character varying(255) NOT NULL,
          "TenantID" uuid NOT NULL,
          "TargetRole" jsonb DEFAULT '[]'::jsonb,
          "TargetGeo" jsonb,
          "Context" character varying(30) DEFAULT NULL::character varying,
          "ContextId" uuid,
          "Type" character varying(50) DEFAULT NULL::character varying,
          "CreatedAt" timestamp with time zone NOT NULL,
          "CreatedBy" uuid NOT NULL,
          "SurveyRolloutStartDate" timestamp with time zone,
          "SurveyRolloutEndDate" timestamp with time zone,
          "IsActive" boolean DEFAULT false NOT NULL,
          "SurveyForm" jsonb DEFAULT '[]'::jsonb
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."SurveyTracker" (
          "SurveyTrackingID" uuid NOT NULL,
          "SurveyID" uuid NOT NULL,
          "TenantID" uuid NOT NULL,
          "TargetRoleUserId" uuid,
          "Context" character varying(30) DEFAULT NULL::character varying,
          "ContextId" character varying(255) DEFAULT NULL::character varying,
          "SurveySummary" jsonb,
          "SurveyResponseStatusIndividual" character varying(20) DEFAULT 'in_progress'::character varying NOT NULL,
          "CreatedAt" timestamp with time zone NOT NULL,
          "UpdatedAt" timestamp with time zone NOT NULL
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."Tenant" (
          "TenantID" uuid NOT NULL,
          "TenantName" text NOT NULL,
          "TenantDescription" text,
          "TenantType" character varying(255),
          "Taxonomy" character varying(255),
          "CreatedAt" timestamp with time zone DEFAULT now() NOT NULL,
          "UpdatedAt" timestamp with time zone DEFAULT now() NOT NULL,
          "PassingCriteria" character varying(255),
          "ParentID" uuid
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS public."Users" (
          "UserID" uuid NOT NULL,
          "UserName" character varying(100),
          "UserFullName" character varying(200),
          "UserEmail" character varying(150),
          "UserDoB" date,
          "UserMobile" character varying(20),
          "UserGender" character varying(20),
          "UserIsActive" boolean DEFAULT true,
          "UserStateID" character varying(50),
          "UserDistrictID" character varying(50),
          "UserBlockID" character varying(50),
          "UserVillageID" character varying(50),
          "UserPreferredModeOfLearning" character varying(100),
          "UserMotherName" character varying(150),
          "UserWorkDomain" character varying(150),
          "UserFatherName" character varying(150),
          "UserSpouseName" character varying(150),
          "UserWhatDoYouWantToBecome" character varying(200),
          "UserClass" character varying(50),
          "UserPreferredLanguage" character varying(100),
          "UserParentPhone" character varying(20),
          "UserGuardianRelation" character varying(100),
          "UserSubjectTaught" character varying(200),
          "UserMaritalStatus" character varying(50),
          "UserGrade" character varying(50),
          "UserTrainingCheck" boolean,
          "UserDropOutReason" text,
          "UserOwnPhoneCheck" boolean,
          "UserEnrollmentNumber" character varying(100),
          "UserDesignation" character varying(150),
          "UserBoard" character varying(100),
          "UserSubject" character varying(150),
          "UserMainSubject" character varying(150),
          "UserMedium" character varying(100),
          "UserGuardianName" character varying(150),
          "CreatedAt" timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
          "UpdatedAt" timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
          "CreatedBy" character varying(100),
          "UpdatedBy" character varying(100),
          "UserNumOfChildrenWorkingWith" text,
          "UserPhoneType" character varying(50),
          "UserCustomField" jsonb,
          "JobFamily" character varying(150),
          "PSU" character varying(150),
          "GroupMembership" character varying(150),
          "ERPUserID" character varying,
          "IsManager" boolean DEFAULT false,
          "EMPManager" character varying,
          "UserLastLogin" timestamp with time zone,
          reason character varying(255),
          "UserCallLogs" json,
          "UserTypeOfLearner" text,
          "UserInterestedContent" text,
          "UserIsVolunteer" boolean,
          "C2CUserSubProgram" text,
          "UserSupportNeeded" text,
          "UserProgram" character varying(150),
          "UserWorkingVillage" text,
          status character varying(50),
          "UserInterestedToJoin" character varying(100),
          "VolunteerId" text,
          "WhatIsYourPreferredLanguage" text
      );
    `);
    await queryRunner.query(`
      ALTER SEQUENCE public."AttendanceTracker_ATNDID_seq" OWNED BY public."AttendanceTracker"."ATNDID";
    `);
    await queryRunner.query(`
      ALTER SEQUENCE public."Events_id_seq" OWNED BY public."Events".id;
    `);
    await queryRunner.query(`
      ALTER SEQUENCE public."RegistrationTracker_REGID_seq" OWNED BY public."RegistrationTracker"."REGID";
    `);
    await queryRunner.query(`
      ALTER TABLE ONLY public."AttendanceTracker" ALTER COLUMN "ATNDID" SET DEFAULT nextval('public."AttendanceTracker_ATNDID_seq"'::regclass);
    `);
    await queryRunner.query(`
      ALTER TABLE ONLY public."Events" ALTER COLUMN id SET DEFAULT nextval('public."Events_id_seq"'::regclass);
    `);
    await queryRunner.query(`
      ALTER TABLE ONLY public."RegistrationTracker" ALTER COLUMN "REGID" SET DEFAULT nextval('public."RegistrationTracker_REGID_seq"'::regclass);
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AssessmentTracker_pkey') THEN
          ALTER TABLE public."AssessmentTracker"
          ADD CONSTRAINT "AssessmentTracker_pkey" PRIMARY KEY ("AssesTrackingID");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AttendanceTracker_pkey') THEN
          ALTER TABLE public."AttendanceTracker"
          ADD CONSTRAINT "AttendanceTracker_pkey" PRIMARY KEY ("ATNDID");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CohortMember_pkey') THEN
          ALTER TABLE public."CohortMember"
          ADD CONSTRAINT "CohortMember_pkey" PRIMARY KEY ("CohortMemberID");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Cohort_pkey') THEN
          ALTER TABLE public."Cohort"
          ADD CONSTRAINT "Cohort_pkey" PRIMARY KEY ("CohortID");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Content_pkey') THEN
          ALTER TABLE public."Content"
          ADD CONSTRAINT "Content_pkey" PRIMARY KEY (identifier);
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CourseTracker_pkey') THEN
          ALTER TABLE public."CourseTracker"
          ADD CONSTRAINT "CourseTracker_pkey" PRIMARY KEY ("CourseTrackerID");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Events_pkey') THEN
          ALTER TABLE public."Events"
          ADD CONSTRAINT "Events_pkey" PRIMARY KEY (id);
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProjectTaskTracking_pkey') THEN
          ALTER TABLE public."ProjectTaskTracking"
          ADD CONSTRAINT "ProjectTaskTracking_pkey" PRIMARY KEY ("ProjectTaskTrackingId");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProjectTask_pkey') THEN
          ALTER TABLE public."ProjectTask"
          ADD CONSTRAINT "ProjectTask_pkey" PRIMARY KEY ("ProjectTaskId");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Project_pkey') THEN
          ALTER TABLE public."Project"
          ADD CONSTRAINT "Project_pkey" PRIMARY KEY ("ProjectId");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RegistrationTracker_pkey') THEN
          ALTER TABLE public."RegistrationTracker"
          ADD CONSTRAINT "RegistrationTracker_pkey" PRIMARY KEY ("REGID");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SurveyList_pkey') THEN
          ALTER TABLE public."SurveyList"
          ADD CONSTRAINT "SurveyList_pkey" PRIMARY KEY ("SurveyID");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SurveyTracker_pkey') THEN
          ALTER TABLE public."SurveyTracker"
          ADD CONSTRAINT "SurveyTracker_pkey" PRIMARY KEY ("SurveyTrackingID");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Users_pkey') THEN
          ALTER TABLE public."Users"
          ADD CONSTRAINT "Users_pkey" PRIMARY KEY ("UserID");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'content_tracker_composite_pkey') THEN
          ALTER TABLE public."ContentTracker"
          ADD CONSTRAINT content_tracker_composite_pkey PRIMARY KEY ("UserID", "ContentID", "TenantID", "CourseID");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'courses_pkey') THEN
          ALTER TABLE public."Course"
          ADD CONSTRAINT courses_pkey PRIMARY KEY (identifier);
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'events_event_repetition_id_unique') THEN
          ALTER TABLE public."Events"
          ADD CONSTRAINT events_event_repetition_id_unique UNIQUE ("eventRepetitionId");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'question_sets_pkey') THEN
          ALTER TABLE public."QuestionSet"
          ADD CONSTRAINT question_sets_pkey PRIMARY KEY (identifier);
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProjectTaskTracking_ProjectId_fkey') THEN
          ALTER TABLE public."ProjectTaskTracking"
          ADD CONSTRAINT "ProjectTaskTracking_ProjectId_fkey" FOREIGN KEY ("ProjectId") REFERENCES public."Project"("ProjectId");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProjectTaskTracking_ProjectTaskId_fkey') THEN
          ALTER TABLE public."ProjectTaskTracking"
          ADD CONSTRAINT "ProjectTaskTracking_ProjectTaskId_fkey" FOREIGN KEY ("ProjectTaskId") REFERENCES public."ProjectTask"("ProjectTaskId");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProjectTask_ProjectId_fkey') THEN
          ALTER TABLE public."ProjectTask"
          ADD CONSTRAINT "ProjectTask_ProjectId_fkey" FOREIGN KEY ("ProjectId") REFERENCES public."Project"("ProjectId");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_surveytracker_survey') THEN
          ALTER TABLE public."SurveyTracker"
          ADD CONSTRAINT fk_surveytracker_survey FOREIGN KEY ("SurveyID") REFERENCES public."SurveyList"("SurveyID") ON DELETE CASCADE;
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_content_userid ON public."ContentTracker" USING btree ("UserID");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_courses_age_group ON public."Course" USING btree (targetagegroup);
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_courses_author ON public."Course" USING btree (author);
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_courses_channel ON public."Course" USING btree (channel);
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_courses_language ON public."Course" USING btree (contentlanguage);
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_courses_name ON public."Course" USING btree (name);
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_courses_program ON public."Course" USING btree (program);
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_courses_status ON public."Course" USING btree (status);
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_registration_userid_tenant ON public."RegistrationTracker" USING btree ("UserID", "TenantID");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_surveylist_active ON public."SurveyList" USING btree ("IsActive");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_surveylist_context ON public."SurveyList" USING btree ("Context");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_surveylist_created_at ON public."SurveyList" USING btree ("CreatedAt");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_surveylist_tenant ON public."SurveyList" USING btree ("TenantID");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_tracker_context ON public."SurveyTracker" USING btree ("Context", "ContextId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_tracker_status ON public."SurveyTracker" USING btree ("SurveyResponseStatusIndividual");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_tracker_survey ON public."SurveyTracker" USING btree ("SurveyID");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_tracker_tenant ON public."SurveyTracker" USING btree ("TenantID");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_tracker_user ON public."SurveyTracker" USING btree ("TargetRoleUserId");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS public."AssessmentTracker"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."AttendanceTracker"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."Cohort"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."CohortAcYr_Mapping"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."CohortMember"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."Content"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."ContentTracker"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."Course"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."CourseTracker"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."Events"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."Project"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."ProjectTask"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."ProjectTaskTracking"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."QuestionSet"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."RegistrationTracker"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."SurveyList"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."SurveyTracker"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."Tenant"`);
    await queryRunner.query(`DROP TABLE IF EXISTS public."Users"`);
    await queryRunner.query(`DROP SEQUENCE IF EXISTS public."AttendanceTracker_ATNDID_seq"`);
    await queryRunner.query(`DROP SEQUENCE IF EXISTS public."Events_id_seq"`);
    await queryRunner.query(`DROP SEQUENCE IF EXISTS public."RegistrationTracker_REGID_seq"`);
  }
}
