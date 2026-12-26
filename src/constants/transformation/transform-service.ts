import { Injectable } from '@nestjs/common';
import { User } from '../../entities/user.entity';
import { DailyAttendanceReport } from '../../entities/daily-attendance-report.entity';

import {
  UserEventData,
  AttendanceEventData,
  AssessmentTrackingData,
  AssessmentScoreData,
  CourseEnrollmentData,
} from '../../types';

import { Cohort } from 'src/entities/cohort.entity';
import { DatabaseService } from 'src/services/database.service';

import { AttendanceTracker } from 'src/entities/attendance-tracker.entity';
import { AssessmentTracker } from 'src/entities/assessment-tracker.entity';
import { CourseTracker } from 'src/entities/course-tracker.entity';
import { ContentTracker } from 'src/entities/content-tracker.entity';
import { RegistrationTracker } from 'src/entities/registration-tracker.entity';
import { Course } from 'src/entities/course.entity';
import { QuestionSet } from 'src/entities/question-set.entity';
import { Content } from 'src/entities/content.entity';
import { Project } from 'src/entities/project.entity';
import { ProjectTask } from 'src/entities/projectTask.entity';
import { ProjectTaskTracking } from 'src/entities/projectTaskTracking.entity';
import { ExternalCourseData, ExternalQuestionSetData, ExternalContentData } from 'src/types/cron.types';
import { v4 as uuidv4 } from 'uuid';

const MIME_TYPE_TO_CONTENT_TYPE: Record<string, string> = {
  'application/vnd.ekstep.h5p-archive': 'H5P',
  'application/vnd.ekstep.html-archive': 'HTML',
  'audio/mp3': 'AUDIO_MP3',
  'audio/wav': 'AUDIO_WAV',
  'audio/mpeg': 'AUDIO_MPEG',
  'video/mp4': 'VIDEO_MP4',
  'video/webm': 'VIDEO_WEBM',
  'video/x-youtube': 'YOUTUBE',
  'application/epub': 'EPUB',
  'application/pdf': 'PDF',
  'application/vnd.sunbird.questionset': 'ASSESSMENT',
};

@Injectable()
export class TransformService {
  constructor(private readonly dbService: DatabaseService) {}

  private mapMimeTypeToContentType(mimeType: string | null | undefined): string | null {
    if (!mimeType) return null;
    return MIME_TYPE_TO_CONTENT_TYPE[mimeType] || mimeType;
  }

  async transformUserData(data: UserEventData) {
    try {
      // const tenant = data.tenantData?.[0] ?? {}; // Commented out as it's not used

      // Extract custom field values from the new Kafka message structure
      const extractCustomField = (label: string) => {
        // Field not sent at all -> undefined, so the stored column is left unchanged
        if (!data.customFields || !Array.isArray(data.customFields)) {
          return undefined;
        }
        const field = data?.customFields.find((f: any) => f?.label === label);
        if (!field) return undefined;
        if (
          !field.selectedValues ||
          !Array.isArray(field.selectedValues) ||
          field.selectedValues.length === 0
        ) {
          return null;
        }

        const selectedValue = field.selectedValues[0];

        // Handle different types of selectedValues
        if (typeof selectedValue === 'string') {
          return selectedValue;
        } else if (
          typeof selectedValue === 'object' &&
          selectedValue !== null
        ) {
          // Return the 'value' property if it exists, otherwise 'id'
          return selectedValue.id;
        }

        return null;
      };


      // Helper to extract ALL selected values from a custom field by label (comma-separated ids)
      const extractAllCustomFieldValues = (label: string): string | null | undefined => {
        if (!data.customFields || !Array.isArray(data.customFields)) {
          return undefined;
        }
        const field = data.customFields.find((f: any) => f?.label === label);
        if (!field) return undefined;
        if (
          !field.selectedValues ||
          !Array.isArray(field.selectedValues) ||
          field.selectedValues.length === 0
        ) {
          return null;
        }
        const ids = field.selectedValues
          .map((v: any) => {
            if (typeof v === 'string') return v;
            if (typeof v === 'object' && v !== null) return v.id ?? null;
            return null;
          })
          .filter((v: string | null) => v !== null);
        return ids.length > 0 ? ids.join(',') : null;
      };

      // Helper function to convert yes/no to boolean
      const convertToBoolean = (value: string | null | undefined) => {
        if (value === undefined) return undefined;
        if (value === null) return null;
        return value.toLowerCase() === 'yes';
      };

      // Convert status string (active/inactive) to boolean
      const convertStatusToBoolean = (status: string | null | undefined) => {
        if (!status) return undefined;
        return status.toLowerCase() === 'active';
      };

      const transformedData: Partial<User> & Record<string, any> = {
        // Basic user fields - mapping to entity property names (not column names)
        userId: data.userId,
        username: data.username,
        fullName:
          `${data.firstName || ''} ${data.middleName ? data.middleName + ' ' : ''}${data.lastName || ''}`.trim() || undefined,
        email: data.email,
        mobile: data.mobile?.toString(),
        dob: data.dob,
        gender: data.gender,
        status: convertStatusToBoolean(data.status),
        createdAt: data.createdAt ? new Date(data.createdAt) : undefined,
        updatedAt: data.updatedAt ? new Date(data.updatedAt) : undefined,

        // Add enrollmentId from main data
        userEnrollmentNumber: data.enrollmentId,

        // Location fields from custom fields
        stateId: extractCustomField('STATE'),
        districtId: extractCustomField('DISTRICT'),
        blockId: extractCustomField('BLOCK'),
        villageId: extractCustomField('VILLAGE'),
        userWorkingVillage: extractAllCustomFieldValues('WORKING_VILLAGE'),

        // Additional custom fields mapped to entity properties
        userFatherName: extractCustomField('FATHER_NAME'),
        userGuardianName: extractCustomField('NAME_OF_GUARDIAN'),
        userGuardianRelation: extractCustomField('RELATION_WITH_GUARDIAN'),
        userParentPhone: extractCustomField('PARENT_GUARDIAN_PHONE_NO'),
        userClass: extractCustomField(
          'HIGHEST_EDCATIONAL_QUALIFICATION_OR_LAST_PASSED_GRADE',
        ),
        userMaritalStatus: extractCustomField('MARITAL_STATUS'),
        userWhatDoYouWantToBecome: extractCustomField(
          'WHAT_DO_YOU_WANT_TO_BECOME',
        ),
        interestedToJoin: extractCustomField(
          'INTERESTED_TO_JOIN',
        ),
        userDropOutReason: extractCustomField(
          'REASON_FOR_DROP_OUT_FROM_SCHOOL',
        ),
        userWorkDomain: extractCustomField('WHAT_IS_YOUR_PRIMARY_WORK'),

        // Additional fields from new structure
        centerId: extractCustomField('CENTER'),
        phoneTypeAccessible: extractCustomField('TYPE_OF_PHONE_ACCESSIBLE'),
        familyMemberDetails: extractCustomField('FAMILY_MEMBER_DETAILS'),

        // Boolean fields
        userOwnPhoneCheck: convertToBoolean(
          extractCustomField('DOES_THIS_PHONE_BELONG_TO_YOU'),
        ),

        // JobFamily, PSU, GroupMembership mapped to proper columns
        jobFamily: extractCustomField('JOB_FAMILY'),
        psu: extractCustomField('PSU'),
        groupMembership: extractCustomField('EMP_GROUP'),
        program: extractCustomField('PROGRAM'),
        c2cUserSubProgram: extractCustomField('WHAT PROGRAM ARE YOU PART OF')
      };
      return transformedData;
    } catch (error) {
      console.error('Error transforming user data:', error);
      throw error;
    }
  }

  async transformCohortMemberData(data: UserEventData) {
    try {
      const userId = data.userId;
      const cohortMembers = [];

      if (data.cohorts && Array.isArray(data.cohorts)) {
        for (const cohort of data.cohorts) {
          const cohortMember = {
            UserID: userId,
            CohortID: cohort.batchId,
            MemberStatus: cohort.cohortMemberStatus || 'active',
            AcademicYearID: cohort.academicYearId,
            CohortMemberID: cohort.cohortMemberId,
            StatusReason:cohort.statusReason,
            CreatedAt: cohort.createdAt,
            UpdatedAt: cohort.updatedAt,
          };
          cohortMembers.push(cohortMember);
        }
      }

      return cohortMembers;
    } catch (error) {
      console.error('Error transforming cohort member data:', error);
      throw error;
    }
  }

  async transformCohortData(data: any): Promise<Partial<Cohort>> {
    try {
      // Extract custom field values from the new Kafka message structure
      const extractCustomField = (label: string) => {
        // Field not sent at all -> undefined, so the stored column is left unchanged
        if (!data.customFields || !Array.isArray(data.customFields)) {
          return undefined;
        }

        const field = data?.customFields.find((f: any) => f?.label === label);
        if (!field) return undefined;
        if (
          !field.selectedValues ||
          !Array.isArray(field.selectedValues) ||
          field.selectedValues.length === 0
        ) {
          return null;
        }

        const selectedValue = field.selectedValues[0];

        // Handle different types of selectedValues
        if (typeof selectedValue === 'string') {
          return selectedValue;
        } else if (
          typeof selectedValue === 'object' &&
          selectedValue !== null
        ) {
          // Return the 'id' property for cohort fields
          return selectedValue.id;
        }

        return null;
      };


      const transformedData: Partial<Cohort> = {
        cohortId: data.cohortId,
        tenantId: data.tenantId,
        cohortName: data.name,
        createdOn: data.createdAt ? new Date(data.createdAt) : undefined,
        parentId: data.parentId,
        type: data.type,
        status: data.status,

        // Location fields from custom fields
        coStateId: extractCustomField('STATE'),
        coDistrictId: extractCustomField('DISTRICT'),
        coBlockId: extractCustomField('BLOCK'),
        coVillageId: extractCustomField('VILLAGE'),

        // Educational fields
        coBoard: extractCustomField('BOARD'),
        coGrade: extractCustomField('GRADE'),
        coMedium: extractCustomField('MEDIUM'),
        coSubject: extractCustomField('SUBJECT'),

        // Additional fields
        coGoogleMapLink: extractCustomField('GOOGLE_MAP_LINK'),
        coIndustry: extractCustomField('INDUSTRY'),
      };


      return transformedData;
    } catch (error) {
      console.error('Error transforming cohort data:', error);
      throw error;
    }
  }

  async transformCourseData(data: CourseEnrollmentData) {
    return data;
  }

  async transformAttendanceData(data: AttendanceEventData): Promise<{
    attendanceData: Partial<AttendanceTracker>;
    dayColumn: string;
    attendanceValue: string;
  }> {
    try {
      // Parse the attendance date
      const attendanceDate = new Date(data.attendanceDate);
      const year = attendanceDate.getFullYear();
      const month = attendanceDate.getMonth() + 1; // getMonth() returns 0-11
      const day = attendanceDate.getDate();

      // Format day as two-digit string for column mapping
      const dayColumn = `day${day.toString().padStart(2, '0')}`;

      const transformedData: Partial<AttendanceTracker> = {
        tenantId: data.tenantId,
        context: data.context,
        contextId: data.contextId,
        userId: data.userId,
        year: year,
        month: month,
      };

      return {
        attendanceData: transformedData,
        dayColumn: dayColumn,
        attendanceValue: data.attendance,
      };
    } catch (error) {
      console.error('Error transforming attendance data:', error);
      throw error;
    }
  }

  // Keep the old method for backward compatibility if needed
  async transformDailyAttendanceData(data: AttendanceEventData) {
    try {
      const transformedData: Partial<DailyAttendanceReport> = {
        attendanceId: data.attendanceId,
        userId: data.userId,
        cohortId: data.contextId || data.cohortId,
        context: data.context,
        date: data.attendanceDate ? new Date(data.attendanceDate) : new Date(),
        status: data.attendance || data.status,
        metadata: data.metaData || data.metadata,
        createdAt: data.createdAt ? new Date(data.createdAt) : undefined,
        updatedAt: data.updatedAt ? new Date(data.updatedAt) : undefined,
        createdBy: data.createdBy,
        updatedBy: data.updatedBy,
      };
      return transformedData;
    } catch (error) {
      console.error('Error transforming daily attendance data:', error);
      throw error;
    }
  }

  async transformAssessmentTrackerData(data: AssessmentTrackingData): Promise<{
    assessmentData: Partial<AssessmentTracker>;
    scoreDetails: AssessmentScoreData[];
  }> {
    try {
      // Debug the incoming data to identify which field has the problematic value

      const transformedData: Partial<AssessmentTracker> = {
        assessTrackingId: data.assessmentTrackingId,
        assessmentId: data.contentId || data.courseId,
        // Standalone assessments have no course; CourseID is nullable (see migrations)
        courseId: data.courseId ?? null,
        assessmentName: data.assessmentName,
        userId: data.userId,
        tenantId: data.tenantId,
        totalMaxScore: data.totalMaxScore,
        totalScore: data.totalScore,
        timeSpent: parseFloat(String(data.timeSpent)),
        assessmentSummary: JSON.stringify(data.assessmentSummary),
        attemptId: data.attemptId, // Use attemptId from source data
        assessmentType: data.assessmentType,
        evaluatedBy: (data as any).evaluatedBy || undefined,
      };

      const scoreDetails = data.scores || [];

      return {
        assessmentData: transformedData,
        scoreDetails: scoreDetails,
      };
    } catch (error) {
      console.error('Error transforming assessment tracker data:', error);
      throw error;
    }
  }

  async transformCourseTrackerData(
    data: any,
    courseName: string,
  ): Promise<Partial<CourseTracker>> {
    try {
      const transformedData: Partial<CourseTracker> = {
        userId: data.userId,
        tenantId: data.tenantId,
        courseId: data.courseId,
        courseName: courseName,
        courseTrackingStatus: data.status,
        certificateId: data.certificateId || null,
        courseTrackingStartDate: data.createdOn
          ? new Date(data.createdOn)
          : undefined,
        courseTrackingEndDate: data.completedOn
          ? new Date(data.completedOn)
          : undefined,
      };

      return transformedData;
    } catch (error) {
      console.error('Error transforming course tracker data:', error);
      throw error;
    }
  }

  async transformContentTrackerData(
    data: any,
    contentName: string,
  ): Promise<Partial<ContentTracker>> {
    try {
      // Determine content tracking status based on details array
      let contentTrackingStatus = 'inprogress'; // default
      let totalTimeSpent = 0;

      if (data.details && Array.isArray(data.details)) {
        // Calculate total time spent
        totalTimeSpent = data.details.reduce((total, detail) => {
          return total + (detail.duration || 0);
        }, 0);

        // Determine status based on eid values
        const hasStart = data.details.some((detail) => detail.eid === 'START');
        const hasEnd = data.details.some((detail) => detail.eid === 'END');

        if (hasEnd) {
          contentTrackingStatus = 'completed';
        } else if (hasStart) {
          contentTrackingStatus = 'started';
        }
      }

      const transformedData: Partial<ContentTracker> = {
        contentTrackerId: data.contentTrackingId,
        userId: data.userId,
        tenantId: data.tenantId,
        contentId: data.contentId,
        courseId: data.courseId,
        unitId: data.unitId,
        contentName: contentName,
        contentTrackingStatus: contentTrackingStatus,
        timeSpent: totalTimeSpent, // Round to nearest integer
        createdAt: data.createdOn ? new Date(data.createdOn) : new Date(),
        updatedAt: data.updatedOn ? new Date(data.updatedOn) : new Date(),
      };

      return transformedData;
    } catch (error) {
      throw error;
    }
  }

  async transformRegistrationTrackerData(
    data: UserEventData,
  ): Promise<Partial<RegistrationTracker>[]> {
    try {
      const registrationTrackers: Partial<RegistrationTracker>[] = [];

      // Extract platform registration date from user creation
      const platformRegnDate = data.createdAt
        ? new Date(data.createdAt)
        : new Date();

      // Process each tenant data to create registration tracker entries
      if (data.tenantData && Array.isArray(data.tenantData)) {
        for (const tenant of data.tenantData) {
          // Check if roles array exists and is an array
          if (tenant.roles && Array.isArray(tenant.roles)) {
            for (const role of tenant.roles) {
              const registrationTracker: Partial<RegistrationTracker> = {
                userId: data.userId,
                roleId: role.roleId,
                tenantId: tenant.tenantId,
                platformRegnDate: platformRegnDate,
                tenantRegnDate: platformRegnDate, // Same as platform date for new registrations
                status: 'active',
                // Include reason if provided (from tenant, role, or data level)
                reason: (tenant as any).reason || (role as any).reason || (data as any).reason || undefined,
              };
              registrationTrackers.push(registrationTracker);
            }
          }
        }
      }

      return registrationTrackers;
    } catch (error) {
      console.error('Error transforming registration tracker data:', error);
      throw error;
    }
  }

  /**
   * Transform external course data to Course entity format
   */
  async transformExternalCourseData(data: ExternalCourseData): Promise<Partial<Course>> {
    try {
      // Validate required fields
      if (!data.identifier) {
        throw new Error('Course identifier is required');
      }

      // Transform date fields
      const transformDate = (dateValue: string | Date | null | undefined): Date | null => {
        if (!dateValue) return null;
        
        if (typeof dateValue === 'string') {
          const parsed = new Date(dateValue);
          return isNaN(parsed.getTime()) ? null : parsed;
        }
        
        if (dateValue instanceof Date) {
          return isNaN(dateValue.getTime()) ? null : dateValue;
        }
        
        return null;
      };

      // Transform text fields to handle arrays and objects
      const transformText = (value: any): string | null => {
        if (!value) return null;
        
        if (typeof value === 'string') return value;
        if (typeof value === 'number') return value.toString();
        if (Array.isArray(value)) return value.join(', ');
        if (typeof value === 'object') return JSON.stringify(value);
        
        return null;
      };

      const transformedData: Partial<Course> = {
        identifier: data.identifier,
        name: data.name || null,
        author: data.author || null,
        primaryuser: data.primaryuser || null,
        contentlanguage: data.contentlanguage || null,
        status: data.status || null,
        targetagegroup: data.targetagegroup || null,
        childnodes: transformText(data.childnodes),
        keywords: transformText(data.keywords),
        channel: data.channel || null,
        lastpublishedon: transformDate(data.lastpublishedon),
        createdby: data.createdby || null,
        program: data.program || null,
        audience: data.audience || null,
        description: data.description || null,
      };
      return transformedData;
    } catch (error) {
      console.error('Error transforming course data:', error, {
        identifier: data.identifier,
        error: error.message,
      });
      throw error;
    }
  }

  /**
   * Transform external question set data to QuestionSet entity format
   */
  // async transformQuestionSetData(data: ExternalQuestionSetData): Promise<Partial<QuestionSet>> {
  //   try {
  //     // Validate required fields
  //     if (!data.identifier) {
  //       throw new Error('QuestionSet identifier is required');
  //     }

  //     // Transform date fields
  //     const transformDate = (dateValue: string | Date | null | undefined): Date | null => {
  //       if (!dateValue) return null;
        
  //       if (typeof dateValue === 'string') {
  //         const parsed = new Date(dateValue);
  //         return isNaN(parsed.getTime()) ? null : parsed;
  //       }
        
  //       if (dateValue instanceof Date) {
  //         return isNaN(dateValue.getTime()) ? null : dateValue;
  //       }
        
  //       return null;
  //     };

  //     // Transform text fields to handle arrays and objects
  //     const transformText = (value: any): string | null => {
  //       if (!value) return null;
        
  //       if (typeof value === 'string') return value;
  //       if (typeof value === 'number') return value.toString();
  //       if (Array.isArray(value)) return value.join(', ');
  //       if (typeof value === 'object') return JSON.stringify(value);
        
  //       return null;
  //     };

  //     // Handle different field name variations from API
  //     const getFieldValue = (primaryField: any, alternativeField?: any): any => {
  //       return primaryField || alternativeField || null;
  //     };

  //     const transformedData: Partial<QuestionSet> = {
  //       identifier: data.identifier,
  //       name: data.name || null,
  //       childNodes: transformText(getFieldValue(data.childNodes)),
  //       createdOn: transformDate(getFieldValue(data.createdOn)),
  //       program: transformText(getFieldValue(data.program)),
  //       assessmentType: data.assessmentType || null,
  //       contentLanguage: transformText(getFieldValue(data.contentLanguage, data.language)),
  //     };

  //     return transformedData;
  //   } catch (error) {
  //     console.error('Error transforming question set data:', error, {
  //       identifier: data.identifier,
  //       error: error.message,
  //     });
  //     throw error;
  //   }
  // }

  // ...existing code...
  /**
   * Transform external question set data to QuestionSet entity format
   */
  async transformQuestionSetData(data: ExternalQuestionSetData): Promise<Partial<QuestionSet>> {
    try {
      // Validate required fields
      if (!data.identifier) {
        throw new Error('QuestionSet identifier is required');
      }

      // Transform date fields
      const transformDate = (dateValue: string | Date | null | undefined): Date | null => {
        if (!dateValue) return null;

        if (typeof dateValue === 'string') {
          const parsed = new Date(dateValue);
          return isNaN(parsed.getTime()) ? null : parsed;
        }

        if (dateValue instanceof Date) {
          return isNaN(dateValue.getTime()) ? null : dateValue;
        }

        return null;
      };

      // Transform text fields to handle arrays and objects
      const transformText = (value: any): string | null => {
        if (value === undefined || value === null) return null;

        if (typeof value === 'string') return value;
        if (typeof value === 'number') return value.toString();
        if (Array.isArray(value)) return value.join(', ');
        if (typeof value === 'object') return JSON.stringify(value);

        return null;
      };

      // Handle different field name variations from API
      const getFieldValue = (primaryField: any, alternativeField?: any): any => {
        return primaryField ?? alternativeField ?? null;
      };

      const transformedData = {
        identifier: data.identifier,
        name: data.name || null,
        childNodes: transformText(getFieldValue(data.childNodes)),
        createdOn: transformDate(getFieldValue(data.createdOn)),
        program: transformText(getFieldValue(data.program)),
        assessmentType: data.assessmentType || null,
        contentLanguage: transformText(getFieldValue(data.contentLanguage, data.language)),
        // Added status mapping (supports variations like data.status or data.workflowStatus)
        status: data.status,
      };

      return transformedData;
    } catch (error) {
      console.error('Error transforming question set data:', error, {
        identifier: (data && (data as any).identifier) || undefined,
        error: error.message,
      });
      throw error;
    }
  }
// ...existing code...

  /**
   * Transform external content data to Content entity format
   */
  async transformContentData(data: ExternalContentData): Promise<Partial<Content>> {
    try {
      // Validate required fields
      if (!data.identifier) {
        throw new Error('Content identifier is required');
      }

      // Transform date fields
      const transformDate = (dateValue: string | Date | null | undefined): Date | null => {
        if (!dateValue) return null;
        
        if (typeof dateValue === 'string') {
          const parsed = new Date(dateValue);
          return isNaN(parsed.getTime()) ? null : parsed;
        }
        
        if (dateValue instanceof Date) {
          return isNaN(dateValue.getTime()) ? null : dateValue;
        }
        
        return null;
      };

      // Transform text fields to handle arrays and objects
      const transformText = (value: any): string | null => {
        if (!value) return null;
        
        if (typeof value === 'string') return value;
        if (typeof value === 'number') return value.toString();
        if (Array.isArray(value)) return value.join(', ');
        if (typeof value === 'object') return JSON.stringify(value);
        
        return null;
      };

      const transformedData: Partial<Content> = {
        identifier: data.identifier,
        name: data.name || null,
        author: data.author || null,
        primaryCategory: data.primaryCategory || null,
        channel: data.channel || null,
        status: data.status || null,
        contentType: this.mapMimeTypeToContentType(data.mimeType),
        contentLanguage: transformText(data.contentLanguage),
        domains: transformText(data.domains),
        subdomains: transformText(data.subDomains),
        subjects: transformText(data.subjects),
        targetAgeGroup: transformText(data.targetAgeGroup),
        audience: transformText(data.audience),
        program: transformText(data.program),
        keywords: transformText(data.keywords),
        description: data.description || null,
        createdBy: data.createdBy || null,
        lastPublishedOn: transformDate(data.lastPublishedOn),
        createdOn: transformDate(data.createdOn),
      };

      return transformedData;
    } catch (error) {
      console.error('Error transforming content data:', error, {
        identifier: data.identifier,
        error: error.message,
      });
      throw error;
    }
  }

  /**
   * Transform project data from Kafka event to Project entity format
   */
  async transformProjectData(data: any): Promise<Partial<Project>> {
    try {
      // Validate required fields
      if (!data.solution?.solutionId) {
        throw new Error('Solution ID is required');
      }
      if (!data.projectTemplate) {
        throw new Error('Project template is required');
      }

      // Helper to safely parse dates
      const parseDate = (dateValue: any): Date | null => {
        if (!dateValue) return null;
        try {
          const parsed = new Date(dateValue);
          return isNaN(parsed.getTime()) ? null : parsed;
        } catch (error) {
          console.warn(`Failed to parse date: ${dateValue}`);
          return null;
        }
      };

      const transformedData: Partial<Project> = {
        // ProjectId <- solutionId
        ProjectId: data.solution.solutionId,
        
        // ProjectName <- projectTemplate.title
        ProjectName: data.projectTemplate.title || null,
        
        // Board <- projectTemplate.metaData.board
        Board: data.projectTemplate.metaData?.board || null,
        
        // Medium <- projectTemplate.metaData.medium
        Medium: data.projectTemplate.metaData?.medium || null,
        
        // Subject <- projectTemplate.metaData.subject
        Subject: data.projectTemplate.metaData?.subject || null,
        
        // Grade <- projectTemplate.metaData.class
        Grade: data.projectTemplate.metaData?.class || null,
        
        // Type <- projectTemplate.metaData.type
        Type: data.projectTemplate.metaData?.type || null,
        
        // StartDate <- program.startDate
        StartDate: parseDate(data.program?.startDate),
        
        // EndDate <- program.endDate
        EndDate: parseDate(data.program?.endDate),
        
        // CreatedBy <- null (as per mapping)
        CreatedBy: null,
        
        // TenantId and AcademicYear are default - no need to handle
      };

      console.log(
        `[TransformService] Transformed project data: ProjectId=${transformedData.ProjectId}, ProjectName=${transformedData.ProjectName}`
      );

      return transformedData;
    } catch (error) {
      console.error('Error transforming project data:', error);
      throw error;
    }
  }

  /**
   * Transform project tasks data from Kafka event to ProjectTask entity format
   */
  async transformProjectTasksData(data: any): Promise<Partial<ProjectTask>[]> {
    try {
      // Validate required fields
      if (!data.solution?.solutionId) {
        throw new Error('Solution ID is required for project tasks');
      }
      if (!data.projectTemplateTasks || !Array.isArray(data.projectTemplateTasks)) {
        throw new Error('Project template tasks array is required');
      }

      const projectId = data.solution.solutionId;
      const tasks = data.projectTemplateTasks;

      // Build a map of externalId -> _id for parent lookups
      const externalIdToIdMap: Record<string, string> = {};
      tasks.forEach((task: any) => {
        if (task.externalId && task._id) {
          externalIdToIdMap[task.externalId] = task._id;
        }
      });

      // Helper to safely parse dates
      const parseDate = (dateValue: any): Date | null => {
        if (!dateValue) return null;
        try {
          const parsed = new Date(dateValue);
          return isNaN(parsed.getTime()) ? null : parsed;
        } catch (error) {
          console.warn(`Failed to parse date: ${dateValue}`);
          return null;
        }
      };

      // Transform each task
      const transformedTasks: Partial<ProjectTask>[] = tasks.map((task: any) => {
        // Determine ParentId by looking up the _id of the parent task
        let parentId: string | null = null;
        if (task.parentTaskId) {
          // parentTaskId contains the externalId of the parent
          parentId = externalIdToIdMap[task.parentTaskId] || null;
        }

        const transformedTask: Partial<ProjectTask> = {
          // ProjectTaskId <- task._id
          ProjectTaskId: task._id,
          
          // ProjectId <- solutionId
          ProjectId: projectId,
          
          // TaskName <- task.name
          TaskName: task.name || null,
          
          // ParentId <- _id of the parent task (looked up via parentTaskId -> externalId mapping)
          ParentId: parentId,
          
          // StartDate <- task.startDate
          StartDate: parseDate(task.startDate),
          
          // EndDate <- task.endDate
          EndDate: parseDate(task.endDate),
          
          // LearningResource <- task.learningResources (as JSON)
          LearningResource: task.learningResources || null,
          
          // CreatedBy <- null
          CreatedBy: null,
          
          // UpdatedBy <- null
          UpdatedBy: null,
          
          // CreatedAt and UpdatedAt will use database defaults
        };

        return transformedTask;
      });

      console.log(
        `[TransformService] Transformed ${transformedTasks.length} project tasks for ProjectId=${projectId}`
      );

      return transformedTasks;
    } catch (error) {
      console.error('Error transforming project tasks data:', error);
      throw error;
    }
  }

  /**
   * Transform project task update data from direct message to ProjectTask entity format
   * Handles both parent tasks and nested children
   */
  async transformProjectTaskUpdateData(data: any): Promise<Partial<ProjectTask>[]> {
    try {
      // Validate required fields
      if (!data.solutionId) {
        throw new Error('Solution ID is required for project task update');
      }
      if (!data.tasks || !Array.isArray(data.tasks)) {
        throw new Error('Tasks array is required');
      }

      const projectId = data.solutionId;
      const allTasks: Partial<ProjectTask>[] = [];

      console.log(
        `[TransformService] Processing project task update for ProjectId=${projectId}, total parent tasks=${data.tasks.length}`
      );

      // Helper to safely parse dates (handles DD-MM-YYYY format)
      const parseDate = (dateValue: any): Date | null => {
        if (!dateValue) return null;
        try {
          // DD-MM-YYYY only (e.g. "05-01-2025"). ISO dates such as "2025-01-05" or
          // "2025-01-05T10:00:00Z" fall through to standard parsing below.
          if (typeof dateValue === 'string' && /^\d{1,2}-\d{1,2}-\d{4}$/.test(dateValue.trim())) {
            const parts = dateValue.trim().split('-');
            if (parts.length === 3) {
              const day = parseInt(parts[0], 10);
              const month = parseInt(parts[1], 10);
              const year = parseInt(parts[2], 10);
              
              // Validate the parts
              if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
                // Create date with month-1 (JavaScript months are 0-indexed)
                const parsed = new Date(year, month - 1, day);
                return isNaN(parsed.getTime()) ? null : parsed;
              }
            }
          }
          
          // Fallback to standard Date parsing
          const parsed = new Date(dateValue);
          return isNaN(parsed.getTime()) ? null : parsed;
        } catch (error) {
          return null;
        }
      };

      // Process each parent task and its children
      for (const task of data.tasks) {
        // Skip tasks without referenceId
        if (!task.referenceId) {
          console.warn(
            `[TransformService] Skipping task without referenceId: ${task.name || task._id}`
          );
          continue;
        }

        // Extract dates from metaInformation if available, otherwise from task directly
        const startDate = parseDate(
          task.metaInformation?.startDate || task.startDate
        );
        const endDate = parseDate(
          task.metaInformation?.endDate || task.endDate
        );

        // Transform parent task
        const parentTask: Partial<ProjectTask> = {
          ProjectTaskId: task.referenceId, // Use referenceId for matching
          ProjectId: projectId,
          TaskName: task.name || null,
          ParentId: null, // Parent tasks have no parent
          StartDate: startDate,
          EndDate: endDate,
          LearningResource: task.learningResources || null,
          CreatedBy: task.createdBy || null,
          UpdatedBy: task.updatedBy || null,
        };
        allTasks.push(parentTask);

        // Process children if they exist
        if (task.children && Array.isArray(task.children)) {
          for (const child of task.children) {
            // Skip children without referenceId
            if (!child.referenceId) {
              console.warn(
                `[TransformService] Skipping child task without referenceId: ${child.name || child._id}`
              );
              continue;
            }

            // Extract dates from child's metaInformation
            const childStartDate = parseDate(
              child.metaInformation?.startDate || child.startDate
            );
            const childEndDate = parseDate(
              child.metaInformation?.endDate || child.endDate
            );

            const childTask: Partial<ProjectTask> = {
              ProjectTaskId: child.referenceId, // Use referenceId for matching
              ProjectId: projectId,
              TaskName: child.name || null,
              ParentId: task.referenceId, // Reference parent by referenceId
              StartDate: childStartDate,
              EndDate: childEndDate,
              LearningResource: child.learningResources || null,
              CreatedBy: child.createdBy || null,
              UpdatedBy: child.updatedBy || null,
            };
            allTasks.push(childTask);
          }
        }
      }

      console.log(
        `[TransformService] Transformed ${allTasks.length} tasks (including children) for ProjectId=${projectId}`
      );

      return allTasks;
    } catch (error) {
      console.error('Error transforming project task update data:', error);
      throw error;
    }
  }

  /**
   * Transform project sync data to ProjectTaskTracking records
   * Only processes tasks with status === 'completed'
   */
  async transformProjectTaskTrackingData(data: any): Promise<Partial<ProjectTaskTracking>[]> {
    try {
      // Validate required fields
      if (!data.solutionId) {
        throw new Error('Solution ID is required for project task tracking');
      }
      if (!data.tasks || !Array.isArray(data.tasks)) {
        throw new Error('Tasks array is required');
      }

      const projectId = data.solutionId;
      const cohortId = data.entityId || null;
      const trackingRecords: Partial<ProjectTaskTracking>[] = [];

      console.log(
        `[TransformService] Processing project task tracking for ProjectId=${projectId}, total tasks=${data.tasks.length}`
      );

      // Iterate through each task
      for (const task of data.tasks) {
        // Check if parent task is completed
        if (task.status?.toLowerCase() === 'completed' && task.referenceId) {
          const trackingRecord: Partial<ProjectTaskTracking> = {
            ProjectTaskTrackingId: uuidv4(), // Generate unique ID
            ProjectId: projectId,
            ProjectTaskId: task.referenceId, // Use referenceId as the task identifier
            CohortId: cohortId,
            CreatedBy: task.updatedBy || null,
            UpdatedBy: task.updatedBy || null,
          };

          trackingRecords.push(trackingRecord);

          console.log(
            `[TransformService] Added parent task: ${task.name} (referenceId=${task.referenceId})`
          );
        }

        // Check children tasks if they exist
        if (task.children && Array.isArray(task.children)) {
          for (const child of task.children) {
            if (child.status?.toLowerCase() === 'completed' && child.referenceId) {
              const childTrackingRecord: Partial<ProjectTaskTracking> = {
                ProjectTaskTrackingId: uuidv4(), // Generate unique ID
                ProjectId: projectId,
                ProjectTaskId: child.referenceId, // Use child's referenceId
                CohortId: cohortId,
                CreatedBy: child.updatedBy || null,
                UpdatedBy: child.updatedBy || null,
              };

              trackingRecords.push(childTrackingRecord);

              console.log(
                `[TransformService] Added child task: ${child.name} (referenceId=${child.referenceId})`
              );
            }
          }
        }
      }

      console.log(
        `[TransformService] Transformed ${trackingRecords.length} completed task tracking records for ProjectId=${projectId}`
      );

      return trackingRecords;
    } catch (error) {
      console.error('Error transforming project task tracking data:', error);
      throw error;
    }
  }

}
