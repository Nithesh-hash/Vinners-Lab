import { collection, query, where, getDocs, getDoc, doc, writeBatch, Timestamp } from 'firebase/firestore';
import { auth, db } from './firebase';
import type { ProjectCode, ProjectMember, ProjectFaculty, Component, NotificationItem, ProjectIssuedItem, Transaction } from '@/types';
import { notifyAdminOnIssue } from './emailService';
import { MASTER_INVENTORY, MASTER_INVENTORY_BY_ID, hasMissingQuantity } from '@/data/masterInventory';

function validateComponentIssuanceStock(comp: Component, totalRequested: number) {
  if (comp.active === false) {
    throw new Error(`"${comp.name}" is inactive/unverified and cannot be issued until confirmed.`);
  }
  if (hasMissingQuantity(comp)) {
    throw new Error(`Quantity for "${comp.name}" is missing and pending physical verification.`);
  }
  const avail = comp.availableQuantity ?? 0;
  if (avail < totalRequested) {
    throw new Error(`Insufficient stock for "${comp.name}". Requested ${totalRequested}, but only ${avail} unit(s) available.`);
  }
}

/**
 * Returns current academic year format, e.g. "2026-27"
 */
export function getAcademicYear(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth(); // 0 is January, 5 is June
  const startYear = month >= 5 ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endYearShort}`;
}

/**
 * Computes next sequential project code based on chosen prefix (SSV or FSV) and academic year.
 * e.g. "SSV2026-27-0001" or "FSV2026-27-0001"
 * The last 4 digits change and increment sequentially every time a new code is created.
 */
export async function getNextProjectCode(codeType: 'SSV' | 'FSV' = 'SSV'): Promise<string> {
  const acadYear = getAcademicYear();
  const prefix = `${codeType}${acadYear}-`;

  try {
    const q = query(
      collection(db, 'project_codes'),
      where('academicYear', '==', acadYear)
    );
    const snap = await getDocs(q);

    if (snap.empty) {
      return `${prefix}0001`;
    }

    let maxNum = 0;
    snap.docs.forEach(d => {
      const c = d.data().code as string;
      if (c && c.startsWith(prefix)) {
        const parts = c.split('-');
        const lastPart = parts[parts.length - 1];
        const num = parseInt(lastPart, 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    });

    const nextNum = maxNum + 1;
    return `${prefix}${String(nextNum).padStart(4, '0')}`;
  } catch (error) {
    console.warn("Could not query codes for sequence:", error);
    return `${prefix}0001`;
  }
}

/**
 * Computes next sequential student member unique code based on academic year.
 * e.g. "IIC2026-27-0001" where "2026-27" is academic year and "0001" is 4-digit sequential ID.
 * Increments sequentially for every registered student member.
 */
export async function getNextStudentCode(): Promise<string> {
  const acadYear = getAcademicYear();
  const prefix = `IIC${acadYear}-`;

  try {
    const q = query(
      collection(db, 'users'),
      where('role', '==', 'student')
    );
    const snap = await getDocs(q);

    let maxNum = 0;
    snap.docs.forEach(d => {
      const data = d.data();
      const code = (data.studentCode || data.iicCode || '') as string;
      if (code && code.startsWith(prefix)) {
        const parts = code.split('-');
        const lastPart = parts[parts.length - 1];
        const num = parseInt(lastPart, 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    });

    const nextNum = maxNum + 1;
    return `${prefix}${String(nextNum).padStart(4, '0')}`;
  } catch (error) {
    console.warn("Could not query student codes for sequence:", error);
    return `${prefix}0001`;
  }
}

export interface VerifiedUserResult {
  exists: boolean;
  user?: {
    uid: string;
    name: string;
    email: string;
    regNumber: string;
    mobileNumber?: string;
    role: string;
  };
  error?: string;
}

/**
 * Verify whether a registration number or employee ID is registered in the portal
 */
export async function verifyUserInPortal(identifier: string): Promise<VerifiedUserResult> {
  const cleanId = identifier.trim().toUpperCase();
  if (!cleanId) {
    return { exists: false, error: 'Identifier is required' };
  }

  try {
    // 1. Check by regNumber (used for both student regNumber and faculty employee ID)
    const qReg = query(collection(db, 'users'), where('regNumber', '==', cleanId));
    const snapReg = await getDocs(qReg);

    if (!snapReg.empty) {
      const data = snapReg.docs[0].data();
      return {
        exists: true,
        user: {
          uid: snapReg.docs[0].id,
          name: data.name || '',
          email: data.email || '',
          regNumber: data.regNumber || cleanId,
          mobileNumber: data.mobileNumber || '',
          role: data.role || 'student'
        }
      };
    }

    // 2. Fallback check by email (in case entered email)
    if (cleanId.includes('@')) {
      const qEmail = query(collection(db, 'users'), where('email', '==', cleanId.toLowerCase()));
      const snapEmail = await getDocs(qEmail);
      if (!snapEmail.empty) {
        const data = snapEmail.docs[0].data();
        return {
          exists: true,
          user: {
            uid: snapEmail.docs[0].id,
            name: data.name || '',
            email: data.email || '',
            regNumber: data.regNumber || cleanId,
            mobileNumber: data.mobileNumber || '',
            role: data.role || 'student'
          }
        };
      }
    }

    return { exists: false, error: 'User is not registered in the portal' };
  } catch (error: any) {
    console.error("Error verifying user:", error);
    return { exists: false, error: error.message || 'Verification lookup failed' };
  }
}

export interface SsvFsvMemberRecord {
  regNumber: string;
  name: string;
  email: string;
  mobileNumber: string;
  role: 'student' | 'faculty';
  codeType: 'SSV' | 'FSV';
  codeTypes?: ('SSV' | 'FSV')[];
  projectCode?: string;
}

export interface SsvFsvVerifyResult {
  exists: boolean;
  member?: SsvFsvMemberRecord;
  error?: string;
}

/**
 * Verifies a pre-registered SSV or FSV student/faculty record by exact document ID
 * in `ssv_fsv_members` (supports unauthenticated signup lookup without exposing list queries).
 */
export async function verifySsvFsvMember(
  identifier: string,
  role: 'student' | 'faculty',
  codeType: 'SSV' | 'FSV'
): Promise<SsvFsvVerifyResult> {
  const cleanId = identifier.trim().toUpperCase();
  if (!cleanId) {
    return {
      exists: false,
      error: role === 'faculty' ? 'Please enter your Faculty Employee ID' : 'Please enter your Registration Number'
    };
  }

  // Try exact candidate doc IDs in priority order (all single-doc getDoc calls)
  const candidateIds = [
    `${codeType}_${role}_${cleanId}`,
    `${codeType}_${cleanId}`,
    cleanId
  ];

  try {
    for (const docId of candidateIds) {
      const snap = await getDoc(doc(db, 'ssv_fsv_members', docId));
      if (!snap.exists()) continue;

      const data = snap.data() as Partial<SsvFsvMemberRecord>;
      const docRole = data.role || role;
      const matchesType =
        data.codeType === codeType ||
        (Array.isArray(data.codeTypes) && data.codeTypes.includes(codeType));

      if (docRole !== role) {
        return {
          exists: false,
          error: `ID "${cleanId}" is registered as a ${docRole === 'faculty' ? 'Faculty Guide' : 'Student'}. Please switch tabs above.`
        };
      }

      if (!matchesType) {
        continue;
      }

      return {
        exists: true,
        member: {
          regNumber: (data.regNumber || cleanId).trim().toUpperCase(),
          name: (data.name || '').trim(),
          email: (data.email || '').trim().toLowerCase(),
          mobileNumber: (data.mobileNumber || '').replace(/\D/g, '').slice(0, 10),
          role: docRole,
          codeType,
          projectCode: data.projectCode ? String(data.projectCode).trim().toUpperCase() : undefined
        }
      };
    }

    return {
      exists: false,
      error: `No ${codeType} ${role === 'faculty' ? 'faculty' : 'student'} record found for "${cleanId}". Please verify your ID or contact the Lab Administrator.`
    };
  } catch (error: any) {
    console.error("Error verifying SSV/FSV member:", error);
    return {
      exists: false,
      error: error?.code === 'permission-denied'
        ? 'Verification service permissions are being updated. Please contact the Lab Administrator.'
        : (error.message || 'Verification lookup failed. Please try again.')
    };
  }
}

/**
 * Deeply strips undefined fields from an object or array.
 * Firestore WriteBatch throws an error if any field in an object or array is undefined.
 */
export function cleanForFirestore<T>(input: T): T {
  if (input === null || input === undefined) {
    return null as any;
  }
  // Preserve Date and Firestore Timestamp instances
  if (input instanceof Date || (input && typeof input === 'object' && 'toDate' in input)) {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map(item => cleanForFirestore(item)) as any;
  }
  if (typeof input === 'object') {
    const cleaned: Record<string, any> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value !== undefined) {
        cleaned[key] = cleanForFirestore(value);
      }
    }
    return cleaned as any;
  }
  return input;
}

/**
 * Syncs SSV/FSV student and faculty members into `ssv_fsv_members`
 * so unauthenticated users can verify their details during signup.
 */
function syncProjectMembersToLookupBatch(
  batch: ReturnType<typeof writeBatch>,
  code: string,
  codeType: 'SSV' | 'FSV',
  students: ProjectMember[],
  faculties: ProjectFaculty[]
): void {
  students.forEach(student => {
    const regNo = (student.regNumber || '').trim().toUpperCase();
    if (!regNo) return;
    const memberRef = doc(db, 'ssv_fsv_members', `${codeType}_student_${regNo}`);
    batch.set(
      memberRef,
      cleanForFirestore({
        regNumber: regNo,
        name: student.name,
        email: student.email || '',
        mobileNumber: student.mobileNumber || '',
        role: 'student',
        codeType,
        projectCode: code,
        updatedAt: Timestamp.now()
      }),
      { merge: true }
    );
  });

  faculties.forEach(fac => {
    const facId = (fac.employeeId || '').trim().toUpperCase();
    if (!facId) return;
    const memberRef = doc(db, 'ssv_fsv_members', `${codeType}_faculty_${facId}`);
    batch.set(
      memberRef,
      cleanForFirestore({
        regNumber: facId,
        name: fac.name,
        email: fac.email || '',
        mobileNumber: fac.mobileNumber || '',
        role: 'faculty',
        codeType,
        projectCode: code,
        updatedAt: Timestamp.now()
      }),
      { merge: true }
    );
  });
}

/**
 * Creates a project code document and initial notifications
 */
export async function createProjectCodeRecord(params: {
  code: string;
  codeType?: 'SSV' | 'FSV';
  faculty: ProjectFaculty;
  faculty2?: ProjectFaculty;
  faculties?: ProjectFaculty[];
  students: ProjectMember[];
  adminId: string;
  adminName: string;
}): Promise<ProjectCode> {
  const { code, faculty, faculty2, faculties, students, adminId, adminName } = params;
  const codeType: 'SSV' | 'FSV' = params.codeType || (code.startsWith('FSV') ? 'FSV' : 'SSV');
  const acadYear = getAcademicYear();
  const batch = writeBatch(db);

  const codeRef = doc(db, 'project_codes', code);
  const studentRegNumbers = Array.from(new Set(students.map(s => (s.regNumber || '').trim().toUpperCase()).filter(Boolean)));
  
  // Faculty #1 (Compulsory)
  const facultyEmployeeId = (faculty.employeeId || '').trim().toUpperCase();
  const facultyEmail = (faculty.email || '').trim().toLowerCase();

  const sanitizedFaculty: ProjectFaculty = {
    name: faculty.name.trim(),
    employeeId: facultyEmployeeId,
    mobileNumber: faculty.mobileNumber.trim()
  };
  if (facultyEmail) sanitizedFaculty.email = facultyEmail;
  if (faculty.uid) sanitizedFaculty.uid = faculty.uid.trim();

  // Faculty #2 (Optional)
  let sanitizedFaculty2: ProjectFaculty | undefined = undefined;
  if (faculty2 && faculty2.name?.trim() && faculty2.employeeId?.trim()) {
    const f2Id = faculty2.employeeId.trim().toUpperCase();
    sanitizedFaculty2 = {
      name: faculty2.name.trim(),
      employeeId: f2Id,
      mobileNumber: (faculty2.mobileNumber || '').trim()
    };
    if (faculty2.email) sanitizedFaculty2.email = faculty2.email.trim().toLowerCase();
    if (faculty2.uid) sanitizedFaculty2.uid = faculty2.uid.trim();
  }

  const allFaculties: ProjectFaculty[] = faculties && faculties.length > 0
    ? faculties
    : ([sanitizedFaculty, sanitizedFaculty2].filter(Boolean) as ProjectFaculty[]);

  const facultyEmployeeIds = Array.from(new Set(allFaculties.map(f => (f.employeeId || '').trim().toUpperCase()).filter(Boolean)));

  const sanitizedStudents: ProjectMember[] = students.map(s => {
    const item: ProjectMember = {
      name: s.name.trim(),
      regNumber: s.regNumber.trim().toUpperCase()
    };
    if (s.mobileNumber && s.mobileNumber.trim()) {
      item.mobileNumber = s.mobileNumber.trim();
    }
    if (s.email && s.email.trim()) {
      item.email = s.email.trim();
    }
    if (s.uid && s.uid.trim()) {
      item.uid = s.uid.trim();
    }
    return item;
  });

  const projectCodeData: ProjectCode = {
    id: code,
    code,
    codeType,
    academicYear: acadYear,
    faculty: sanitizedFaculty,
    ...(sanitizedFaculty2 ? { faculty2: sanitizedFaculty2 } : {}),
    faculties: allFaculties,
    students: sanitizedStudents,
    studentRegNumbers,
    facultyEmployeeId,
    facultyEmployeeIds,
    createdAt: Timestamp.now(),
    createdByAdminId: adminId,
    createdByName: adminName,
    issuedItems: [],
    status: 'Active'
  };

  // Set project code with strictly cleaned data
  batch.set(codeRef, cleanForFirestore(projectCodeData));

  // Automatically dispatch notification to all team students
  sanitizedStudents.forEach(student => {
    const notifRef = doc(collection(db, 'notifications'));
    const notif: NotificationItem = {
      id: notifRef.id,
      targetRegNumber: student.regNumber.toUpperCase(),
      roleTarget: 'student',
      title: `Project Code Assigned: ${code}`,
      message: `You have been added to Project Code ${code} guided by Faculty ${allFaculties.map(f => f.name).join(' & ')}. You can now collect authorized hardware components from Vinner Lab.`,
      type: 'code_generated',
      projectCode: code,
      isRead: false,
      createdAt: Timestamp.now(),
      urgency: 'info'
    };
    if (student.uid) {
      notif.userId = student.uid;
    }
    batch.set(notifRef, cleanForFirestore(notif));
  });

  // Automatically dispatch notification to all faculty guides
  allFaculties.forEach(fac => {
    const facId = (fac.employeeId || '').trim().toUpperCase();
    if (!facId) return;
    const facultyNotifRef = doc(collection(db, 'notifications'));
    const facultyNotif: NotificationItem = {
      id: facultyNotifRef.id,
      targetRegNumber: facId,
      roleTarget: 'faculty',
      title: `Project Code Registered: ${code}`,
      message: `Project Code ${code} has been registered with ${sanitizedStudents.length} students under your guidance (${fac.name}). Component checkouts will be tracked under this code.`,
      type: 'code_generated',
      projectCode: code,
      isRead: false,
      createdAt: Timestamp.now(),
      urgency: 'info'
    };
    if (fac.uid) {
      facultyNotif.userId = fac.uid;
    }
    batch.set(facultyNotifRef, cleanForFirestore(facultyNotif));
  });

  syncProjectMembersToLookupBatch(batch, code, codeType, sanitizedStudents, allFaculties);

  await batch.commit();
  return projectCodeData;
}

/**
 * Deletes a project code record and its associated notifications from Firestore
 */
export async function deleteProjectCodeRecord(code: string): Promise<void> {
  const batch = writeBatch(db);
  const codeRef = doc(db, 'project_codes', code);
  batch.delete(codeRef);

  // Clean up notifications generated for this project code
  try {
    const notifQ = query(collection(db, 'notifications'), where('projectCode', '==', code));
    const notifSnap = await getDocs(notifQ);
    notifSnap.forEach(nDoc => {
      batch.delete(doc(db, 'notifications', nDoc.id));
    });
  } catch (e) {
    console.warn("Could not batch delete notifications for code:", code, e);
  }

  await batch.commit();
}

/**
 * Calculates due date status: overdue, days remaining, nearing warning
 */
export function getDueDateStatus(dueDate: any): {
  isOverdue: boolean;
  isNearing: boolean;
  daysRemaining: number;
  formattedDate: string;
} {
  if (!dueDate) {
    return { isOverdue: false, isNearing: false, daysRemaining: 0, formattedDate: 'N/A' };
  }

  const targetDate: Date = dueDate.toDate ? dueDate.toDate() : new Date(dueDate.seconds ? dueDate.seconds * 1000 : dueDate);
  const now = new Date();
  
  const diffTime = targetDate.getTime() - now.getTime();
  const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  const isOverdue = daysRemaining < 0;
  // Nearing if 7 days or fewer remaining (and not already past)
  const isNearing = daysRemaining >= 0 && daysRemaining <= 7;

  return {
    isOverdue,
    isNearing,
    daysRemaining,
    formattedDate: targetDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  };
}

/**
 * Issues a hardware component under a specific Project Code to a selected student
 */
export async function issueComponentUnderProjectCode(params: {
  projectCode: ProjectCode;
  selectedStudent: ProjectMember;
  component: Component;
  quantity: number;
  dueDate: Date;
  adminId: string;
  adminName: string;
  notes?: string;
}): Promise<string> {
  const { projectCode, selectedStudent, component, quantity, dueDate, adminId, adminName, notes } = params;

  validateComponentIssuanceStock(component, quantity);
  const curAvail = Math.max(0, Number(component.availableQuantity) || 0);

  const batch = writeBatch(db);
  const txRef = doc(collection(db, 'transactions'));
  const dueTimestamp = Timestamp.fromDate(dueDate);
  const cleanCollectorReg = selectedStudent.regNumber.trim().toUpperCase();
  const facultyEmployeeId = (projectCode.facultyEmployeeId || projectCode.faculty?.employeeId || '').trim().toUpperCase();
  const allTeamRegNumbers = Array.from(new Set([
    ...(projectCode.studentRegNumbers || []),
    ...(projectCode.students || []).map(s => s.regNumber)
  ].map(r => (r || '').trim().toUpperCase()).filter(Boolean)));

  // 1. Create Transaction
  const transactionData = {
    id: txRef.id,
    componentId: component.id,
    componentCode: component.code || '',
    componentName: component.name,
    studentId: selectedStudent.uid || '',
    studentName: selectedStudent.name.trim(),
    studentRegNumber: cleanCollectorReg,
    studentEmail: (selectedStudent.email || '').trim().toLowerCase(),
    studentMobile: selectedStudent.mobileNumber || '',
    studentCode: selectedStudent.studentCode || '',
    quantity,
    returnedQuantity: 0,
    expectedReturnDate: dueTimestamp,
    issueDate: Timestamp.now(),
    status: 'Checked Out',
    issuedByAdminId: adminId,
    issuedByAdminName: adminName,
    adminNotes: notes || '',
    // Project Code Linkage
    projectCode: projectCode.code.trim().toUpperCase(),
    facultyEmployeeId,
    facultyName: projectCode.faculty?.name || '',
    facultyMobile: projectCode.faculty?.mobileNumber || '',
    teamStudentRegNumbers: allTeamRegNumbers,
    teamStudents: projectCode.students || [],
    collectedByStudentName: selectedStudent.name.trim(),
    collectedByStudentRegNumber: cleanCollectorReg
  };
  batch.set(txRef, cleanForFirestore(transactionData));

  // 2. Update Inventory Quantities
  const compRef = doc(db, 'inventory', component.id);
  batch.update(compRef, cleanForFirestore({
    availableQuantity: Math.max(0, curAvail - quantity),
    issuedQuantity: (component.issuedQuantity || 0) + quantity,
    updatedAt: Timestamp.now()
  }));

  // 3. Update Project Code record with issued item
  const codeRef = doc(db, 'project_codes', projectCode.code);
  const newIssuedItem: ProjectIssuedItem = {
    transactionId: txRef.id,
    componentId: component.id,
    componentName: component.name,
    quantity,
    returnedQuantity: 0,
    collectedByStudentName: selectedStudent.name.trim(),
    collectedByStudentRegNumber: cleanCollectorReg,
    issueDate: Timestamp.now(),
    expectedReturnDate: dueTimestamp,
    status: 'Checked Out'
  };

  const activeFaculties: ProjectFaculty[] = projectCode.faculties && projectCode.faculties.length > 0
    ? projectCode.faculties
    : ([projectCode.faculty, projectCode.faculty2].filter(Boolean) as ProjectFaculty[]);
  const facultyEmployeeIds = Array.from(new Set([
    facultyEmployeeId,
    ...(projectCode.facultyEmployeeIds || []),
    ...activeFaculties.map(f => (f.employeeId || '').trim().toUpperCase())
  ].filter(Boolean)));

  const updatedIssuedItems = [...(projectCode.issuedItems || []), newIssuedItem];
  batch.update(codeRef, cleanForFirestore({
    issuedItems: updatedIssuedItems,
    studentRegNumbers: allTeamRegNumbers,
    facultyEmployeeId,
    facultyEmployeeIds,
    updatedAt: Timestamp.now()
  }));

  // 4. Send Notifications to ALL students and faculty in the team
  const formattedDueDate = dueDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  // Notifications for all team students
  projectCode.students.forEach(student => {
    const notifRef = doc(collection(db, 'notifications'));
    const sReg = (student.regNumber || '').trim().toUpperCase();
    const isCollector = sReg === cleanCollectorReg;
    const notif: NotificationItem = {
      id: notifRef.id,
      targetRegNumber: sReg,
      roleTarget: 'student',
      title: `Hardware Issued: ${component.name}`,
      message: `${quantity}x ${component.name} issued to ${isCollector ? 'you' : selectedStudent.name} (${cleanCollectorReg}) under Code ${projectCode.code}. Due date: ${formattedDueDate}.`,
      type: 'component_issued',
      projectCode: projectCode.code,
      componentName: component.name,
      dueDate: dueTimestamp,
      isRead: false,
      createdAt: Timestamp.now(),
      urgency: 'info'
    };
    if (student.uid) {
      notif.userId = student.uid;
    }
    batch.set(notifRef, cleanForFirestore(notif));
  });

  // Notifications for all faculty guides
  activeFaculties.forEach(fac => {
    const fId = (fac.employeeId || '').trim().toUpperCase();
    if (!fId) return;
    const facultyNotifRef = doc(collection(db, 'notifications'));
    const facultyNotif: NotificationItem = {
      id: facultyNotifRef.id,
      targetRegNumber: fId,
      roleTarget: 'faculty',
      title: `Component Issued for Code ${projectCode.code}`,
      message: `${quantity}x ${component.name} issued to student ${selectedStudent.name} (${cleanCollectorReg}) under Project Code ${projectCode.code}. Due date: ${formattedDueDate}.`,
      type: 'component_issued',
      projectCode: projectCode.code,
      componentName: component.name,
      dueDate: dueTimestamp,
      isRead: false,
      createdAt: Timestamp.now(),
      urgency: 'info'
    };
    if (fac.uid) {
      facultyNotif.userId = fac.uid;
    }
    batch.set(facultyNotifRef, cleanForFirestore(facultyNotif));
  });

  await batch.commit();

  // Send automated email notification to admin upon issuance with complete student details
  try {
    notifyAdminOnIssue({
      studentName: selectedStudent.name.trim(),
      studentRegNumber: cleanCollectorReg,
      studentEmail: selectedStudent.email,
      studentMobile: selectedStudent.mobileNumber,
      studentCode: selectedStudent.studentCode,
      projectCode: projectCode.code,
      facultyName: projectCode.faculty?.name,
      facultyMobile: projectCode.faculty?.mobileNumber,
      componentCode: component.code,
      componentName: component.name,
      category: component.category,
      quantity,
      issueDate: new Date(),
      dueDate,
      adminName: adminName || 'Lab Admin',
      projectPurpose: notes || `Project Code: ${projectCode.code}`,
      transactionId: txRef.id
    }).catch(e => console.warn("Issue email error:", e));
  } catch (err) {
    console.warn("Could not dispatch issue email alert:", err);
  }

  return txRef.id;
}

/**
 * Issues multiple hardware components together under a specific Project Code to a selected student in one atomic batch.
 */
export async function issueMultipleComponentsUnderProjectCode(params: {
  projectCode: ProjectCode;
  selectedStudent?: ProjectMember;
  selectedRecipient?: {
    name: string;
    regNumber?: string;
    employeeId?: string;
    mobileNumber?: string;
    email?: string;
    uid?: string;
    studentCode?: string;
    role?: 'student' | 'faculty';
  };
  items: Array<{
    component: Component;
    quantity: number;
  }>;
  dueDate: Date;
  adminId: string;
  adminName: string;
  notes?: string;
}): Promise<string[]> {
  const { projectCode, selectedStudent, selectedRecipient, items, dueDate, adminId, adminName, notes } = params;
  const recipient = selectedRecipient || selectedStudent;
  if (!recipient) {
    throw new Error('Please select a student or faculty recipient for hardware issuance.');
  }

  if (items.length === 0) {
    throw new Error('At least one component must be selected.');
  }

  // 1. Verify stock across items (grouping duplicates if any)
  const qtyMap = new Map<string, number>();
  for (const item of items) {
    const cur = qtyMap.get(item.component.id) || 0;
    qtyMap.set(item.component.id, cur + item.quantity);
  }

  for (const item of items) {
    if (item.component.id.startsWith('other_')) continue;
    const totalRequested = qtyMap.get(item.component.id) || 0;
    validateComponentIssuanceStock(item.component, totalRequested);
  }

  const batch = writeBatch(db);
  const dueTimestamp = Timestamp.fromDate(dueDate);
  const txIds: string[] = [];
  const newIssuedItems: ProjectIssuedItem[] = [];

  const recObj = recipient as any;
  const cleanCollectorReg = (recObj.regNumber || recObj.employeeId || '').trim().toUpperCase();
  const collectorName = recObj.name ? String(recObj.name).trim() : 'Recipient';
  const isFacultyRecipient = recObj.role === 'faculty' || Boolean(recObj.employeeId);

  const facultyEmployeeId = (projectCode.facultyEmployeeId || projectCode.faculty?.employeeId || '').trim().toUpperCase();
  const facultyEmail = (projectCode.faculty?.email || '').trim().toLowerCase();
  const allTeamRegNumbers = Array.from(new Set([
    ...(projectCode.studentRegNumbers || []),
    ...(projectCode.students || []).map(s => s.regNumber),
    cleanCollectorReg
  ].map(r => (r || '').trim().toUpperCase()).filter(Boolean)));

  // 2. Create transactions for each component
  for (const item of items) {
    const txRef = doc(collection(db, 'transactions'));
    txIds.push(txRef.id);

    const transactionData = {
      id: txRef.id,
      componentId: item.component.id,
      componentCode: item.component.code || '',
      componentName: item.component.name,
      studentId: recipient.uid || '',
      studentName: collectorName,
      studentRegNumber: cleanCollectorReg,
      studentEmail: (recipient.email || '').trim().toLowerCase(),
      studentMobile: recipient.mobileNumber || '',
      studentCode: recipient.studentCode || '',
      recipientRole: isFacultyRecipient ? 'faculty' : 'student',
      quantity: item.quantity,
      returnedQuantity: 0,
      expectedReturnDate: dueTimestamp,
      issueDate: Timestamp.now(),
      status: 'Checked Out',
      issuedByAdminId: adminId,
      issuedByAdminName: adminName,
      adminNotes: notes || '',
      // Project Code Linkage
      projectCode: projectCode.code.trim().toUpperCase(),
      facultyEmployeeId,
      facultyEmail,
      facultyName: projectCode.faculty?.name || '',
      facultyMobile: projectCode.faculty?.mobileNumber || '',
      teamStudentRegNumbers: allTeamRegNumbers,
      teamStudents: projectCode.students || [],
      collectedByStudentName: collectorName,
      collectedByStudentRegNumber: cleanCollectorReg
    };
    batch.set(txRef, cleanForFirestore(transactionData));

    newIssuedItems.push({
      transactionId: txRef.id,
      componentId: item.component.id,
      componentName: item.component.name,
      quantity: item.quantity,
      returnedQuantity: 0,
      collectedByStudentName: collectorName,
      collectedByStudentRegNumber: cleanCollectorReg,
      issueDate: Timestamp.now(),
      expectedReturnDate: dueTimestamp,
      status: 'Checked Out'
    });
  }

  // 3. Update inventory for each component
  const updatedComps = new Set<string>();
  for (const item of items) {
    if (item.component.id.startsWith('other_')) continue;
    if (!updatedComps.has(item.component.id)) {
      updatedComps.add(item.component.id);
      const totalToDeduct = qtyMap.get(item.component.id) || item.quantity;
      const compRef = doc(db, 'inventory', item.component.id);
      const curAvail = Math.max(0, Number(item.component.availableQuantity) || 0);
      batch.update(compRef, cleanForFirestore({
        availableQuantity: Math.max(0, curAvail - totalToDeduct),
        issuedQuantity: (item.component.issuedQuantity || 0) + totalToDeduct,
        updatedAt: Timestamp.now()
      }));
    }
  }

  // 4. Update Project Code with all new issued items and synced team arrays
  const codeRef = doc(db, 'project_codes', projectCode.code);
  const updatedIssuedItems = [...(projectCode.issuedItems || []), ...newIssuedItems];
  batch.update(codeRef, cleanForFirestore({
    issuedItems: updatedIssuedItems,
    studentRegNumbers: allTeamRegNumbers,
    facultyEmployeeId,
    updatedAt: Timestamp.now()
  }));

  // 5. Send consolidated Notifications to ALL team students and faculty
  const formattedDueDate = dueDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const itemsSummary = items.map(i => `${i.quantity}x ${i.component.name}`).join(', ');

  projectCode.students.forEach(student => {
    const notifRef = doc(collection(db, 'notifications'));
    const sReg = (student.regNumber || '').trim().toUpperCase();
    const isCollector = sReg === cleanCollectorReg;
    const notif: NotificationItem = {
      id: notifRef.id,
      targetRegNumber: sReg,
      roleTarget: 'student',
      title: `Hardware Issued (${items.length} items)`,
      message: `${itemsSummary} issued to ${isCollector ? 'you' : collectorName} (${cleanCollectorReg}) under Code ${projectCode.code}. Due date: ${formattedDueDate}.`,
      type: 'component_issued',
      projectCode: projectCode.code,
      componentName: items.length === 1 ? items[0].component.name : `${items.length} components`,
      dueDate: dueTimestamp,
      isRead: false,
      createdAt: Timestamp.now(),
      urgency: 'info'
    };
    if (student.uid) {
      notif.userId = student.uid;
    }
    batch.set(notifRef, cleanForFirestore(notif));
  });

  // Notifications for all faculty guides
  const activeFaculties: ProjectFaculty[] = projectCode.faculties && projectCode.faculties.length > 0
    ? projectCode.faculties
    : ([projectCode.faculty, projectCode.faculty2].filter(Boolean) as ProjectFaculty[]);

  activeFaculties.forEach(fac => {
    const fId = (fac.employeeId || '').trim().toUpperCase();
    if (!fId) return;
    const facultyNotifRef = doc(collection(db, 'notifications'));
    const facultyNotif: NotificationItem = {
      id: facultyNotifRef.id,
      targetRegNumber: fId,
      roleTarget: 'faculty',
      title: `Hardware Issued under Code ${projectCode.code}`,
      message: `${itemsSummary} issued to ${isFacultyRecipient ? 'faculty guide' : 'student'} ${collectorName} (${cleanCollectorReg}) under Project Code ${projectCode.code}. Due date: ${formattedDueDate}.`,
      type: 'component_issued',
      projectCode: projectCode.code,
      componentName: items.length === 1 ? items[0].component.name : `${items.length} components`,
      dueDate: dueTimestamp,
      isRead: false,
      createdAt: Timestamp.now(),
      urgency: 'info'
    };
    if (fac.uid) {
      facultyNotif.userId = fac.uid;
    }
    batch.set(facultyNotifRef, cleanForFirestore(facultyNotif));
  });

  await batch.commit();

  // 6. Send automated email alerts to admin with complete student credentials
  try {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const txId = txIds[i];
      notifyAdminOnIssue({
        studentName: collectorName,
        studentRegNumber: cleanCollectorReg,
        studentEmail: recObj.email,
        studentMobile: recObj.mobileNumber,
        studentCode: recObj.studentCode,
        projectCode: projectCode.code,
        facultyName: projectCode.faculty?.name,
        facultyMobile: projectCode.faculty?.mobileNumber,
        componentCode: item.component.code,
        componentName: item.component.name,
        category: item.component.category,
        quantity: item.quantity,
        issueDate: new Date(),
        dueDate: dueDate,
        adminName: adminName || 'Lab Admin',
        projectPurpose: notes || `Project Code: ${projectCode.code}`,
        transactionId: txId
      }).catch(e => console.warn("Project issue email error:", e));
    }
  } catch (mailErr) {
    console.warn("Could not dispatch project code issue emails:", mailErr);
  }

  return txIds;
}

/**
 * Automatically checks active checkouts for approaching due dates (<= 7 days) or overdue items,
 * and records notification alerts to Firestore automatically without duplicate spam.
 */
export async function checkAndAutoSendDueDateNotifications(): Promise<number> {
  if (!auth.currentUser) return 0;
  try {
    const q = query(collection(db, 'transactions'), where('status', '==', 'Checked Out'));
    const snap = await getDocs(q);
    if (snap.empty) return 0;

    const batch = writeBatch(db);
    let createdCount = 0;

    for (const docSnap of snap.docs) {
      const tx = docSnap.data() as any;
      if (!tx.expectedReturnDate) continue;

      const outstanding = (tx.quantity || 0) - (tx.returnedQuantity || 0);
      if (outstanding <= 0) continue;

      const status = getDueDateStatus(tx.expectedReturnDate);
      if (!status.isNearing && !status.isOverdue) continue;

      const urgency: 'danger' | 'warning' = status.isOverdue ? 'danger' : 'warning';
      const statusType: 'overdue_alert' | 'due_date_warning' = status.isOverdue ? 'overdue_alert' : 'due_date_warning';
      const studentReg = tx.studentRegNumber ? tx.studentRegNumber.toUpperCase() : '';

      if (!studentReg) continue;

      // Deterministic ID prevents duplicate notifications for the same status condition
      const notifId = `auto_due_${tx.id}_${statusType}_${studentReg}`;
      const notifRef = doc(db, 'notifications', notifId);

      const title = status.isOverdue
        ? `⚠️ OVERDUE: Return ${tx.componentName}`
        : `⏰ Return Due Soon: ${tx.componentName} (${status.daysRemaining} days remaining)`;

      const message = status.isOverdue
        ? `The loan of ${outstanding}x ${tx.componentName} issued under Project Code ${tx.projectCode || 'N/A'} was due on ${status.formattedDate}. Please return it to Vinner Lab immediately.`
        : `Reminder: ${outstanding}x ${tx.componentName} issued under Project Code ${tx.projectCode || 'N/A'} is due for return on ${status.formattedDate} (${status.daysRemaining} days left).`;

      const notifData: NotificationItem = {
        id: notifId,
        targetRegNumber: studentReg,
        roleTarget: 'student',
        title,
        message,
        type: statusType,
        projectCode: tx.projectCode || '',
        componentName: tx.componentName,
        dueDate: tx.expectedReturnDate,
        isRead: false,
        createdAt: Timestamp.now(),
        urgency
      };

      if (tx.studentId) {
        notifData.userId = tx.studentId;
      }

      batch.set(notifRef, cleanForFirestore(notifData), { merge: true });
      createdCount++;

      // Also automatically notify faculty
      if (tx.facultyEmployeeId) {
        const facReg = tx.facultyEmployeeId.toUpperCase();
        const facNotifId = `auto_due_fac_${tx.id}_${statusType}_${facReg}`;
        const facNotifRef = doc(db, 'notifications', facNotifId);
        const facNotifData: NotificationItem = {
          id: facNotifId,
          targetRegNumber: facReg,
          roleTarget: 'faculty',
          title: `Project Hardware ${status.isOverdue ? 'Overdue' : 'Due Soon'}: ${tx.componentName}`,
          message: `${tx.componentName} issued to student ${tx.studentName} (${tx.studentRegNumber}) under Code ${tx.projectCode} is ${status.isOverdue ? 'overdue' : 'due on ' + status.formattedDate}.`,
          type: statusType,
          projectCode: tx.projectCode || '',
          componentName: tx.componentName,
          dueDate: tx.expectedReturnDate,
          isRead: false,
          createdAt: Timestamp.now(),
          urgency
        };
        batch.set(facNotifRef, cleanForFirestore(facNotifData), { merge: true });
      }
    }

    if (createdCount > 0) {
      await batch.commit();
    }
    return createdCount;
  } catch (error) {
    console.warn("Auto notification check note:", error);
    return 0;
  }
}

/**
 * Issues multiple hardware components directly to a student (who is not part of SSV or FSV) in one atomic batch.
 * Reflects in the student's personal portal in real-time.
 */
export async function issueMultipleComponentsToStudent(params: {
  student: {
    uid?: string;
    name: string;
    regNumber: string;
    email?: string;
    mobileNumber?: string;
    studentCode?: string;
  };
  items: Array<{
    component: Component;
    quantity: number;
  }>;
  dueDate: Date;
  adminId: string;
  adminName: string;
  notes?: string;
}): Promise<string[]> {
  const { student, items, dueDate, adminId, adminName, notes } = params;

  if (items.length === 0) {
    throw new Error('At least one component must be selected.');
  }

  // 1. Verify stock across items (grouping duplicates if any)
  const qtyMap = new Map<string, number>();
  for (const item of items) {
    const cur = qtyMap.get(item.component.id) || 0;
    qtyMap.set(item.component.id, cur + item.quantity);
  }

  for (const item of items) {
    if (item.component.id.startsWith('other_')) continue;
    const totalRequested = qtyMap.get(item.component.id) || 0;
    validateComponentIssuanceStock(item.component, totalRequested);
  }

  const batch = writeBatch(db);
  const dueTimestamp = Timestamp.fromDate(dueDate);
  const txIds: string[] = [];
  const cleanCollectorReg = student.regNumber.trim().toUpperCase();

  // 2. Create transactions for each component
  for (const item of items) {
    const txRef = doc(collection(db, 'transactions'));
    txIds.push(txRef.id);

    const transactionData: Partial<Transaction> = {
      id: txRef.id,
      componentId: item.component.id,
      componentCode: item.component.code || undefined,
      componentName: item.component.name,
      studentId: student.uid || '',
      studentName: student.name.trim(),
      studentRegNumber: cleanCollectorReg,
      studentEmail: (student.email || '').trim().toLowerCase(),
      studentMobile: student.mobileNumber || '',
      studentCode: student.studentCode || undefined,
      quantity: item.quantity,
      returnedQuantity: 0,
      expectedReturnDate: dueTimestamp,
      issueDate: Timestamp.now(),
      status: 'Checked Out',
      issuedByAdminId: adminId,
      issuedByAdminName: adminName,
      adminNotes: notes || '',
      projectPurpose: notes || 'Direct Student Issue (Individual / Non-SSV/FSV)',
      collectedByStudentName: student.name.trim(),
      collectedByStudentRegNumber: cleanCollectorReg
    };

    batch.set(txRef, cleanForFirestore(transactionData));
  }

  // 3. Update inventory for each component
  const updatedComps = new Set<string>();
  for (const item of items) {
    if (item.component.id.startsWith('other_')) continue;
    if (!updatedComps.has(item.component.id)) {
      updatedComps.add(item.component.id);
      const totalToDeduct = qtyMap.get(item.component.id) || item.quantity;
      const compRef = doc(db, 'inventory', item.component.id);
      const curAvail = Math.max(0, Number(item.component.availableQuantity) || 0);
      batch.update(compRef, cleanForFirestore({
        availableQuantity: Math.max(0, curAvail - totalToDeduct),
        issuedQuantity: (item.component.issuedQuantity || 0) + totalToDeduct,
        updatedAt: Timestamp.now()
      }));
    }
  }

  // 4. Send Consolidated Notification to the student
  const formattedDueDate = dueDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const itemsSummary = items.map(i => `${i.quantity}x ${i.component.name}`).join(', ');

  const notifRef = doc(collection(db, 'notifications'));
  const notif: NotificationItem = {
    id: notifRef.id,
    targetRegNumber: cleanCollectorReg,
    roleTarget: 'student',
    title: `Hardware Issued (${items.length} item${items.length > 1 ? 's' : ''})`,
    message: `${itemsSummary} issued directly to you. Due date: ${formattedDueDate}.`,
    type: 'component_issued',
    componentName: items.length === 1 ? items[0].component.name : `${items.length} components`,
    dueDate: dueTimestamp,
    isRead: false,
    createdAt: Timestamp.now(),
    urgency: 'info'
  };
  if (student.uid) {
    notif.userId = student.uid;
  }
  batch.set(notifRef, cleanForFirestore(notif));
  await batch.commit();

  // 5. Send automated email alerts to admin with complete student details
  try {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const txId = txIds[i];
      notifyAdminOnIssue({
        studentName: student.name.trim(),
        studentRegNumber: cleanCollectorReg,
        studentEmail: student.email,
        studentMobile: student.mobileNumber,
        studentCode: student.studentCode,
        componentCode: item.component.code,
        componentName: item.component.name,
        category: item.component.category,
        quantity: item.quantity,
        issueDate: new Date(),
        dueDate: dueDate,
        adminName: adminName || 'Lab Admin',
        projectPurpose: notes || undefined,
        transactionId: txId
      }).catch(e => console.warn("Issue email error:", e));
    }
  } catch (mailErr) {
    console.warn("Could not dispatch issue email alert:", mailErr);
  }

  return txIds;
}

/**
 * Computes next sequential laboratory component ID starting from C057 onwards.
 * C001-C010 are reserved for later additions; C011-C056 are the master inventory slots.
 */
export function computeNextComponentCode(components: Component[]): string {
  let maxNum = 56;
  for (const comp of components) {
    const candidates = [comp.code, comp.id];
    for (const c of candidates) {
      const raw = (c || '').trim().toUpperCase();
      const match = /^C(\d+)$/.exec(raw);
      if (match) {
        const parsed = parseInt(match[1], 10);
        if (!isNaN(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }
  }
  return `C${String(maxNum + 1).padStart(3, '0')}`;
}

/**
 * Replaces the legacy 25-item inventory with the 46-slot C011-C056 master inventory.
 * Legacy entries are archived (isArchived: true) rather than deleted so historical
 * transactions and return scans continue resolving safely.
 */
export async function syncMasterInventoryCatalogue(
  existingInventory: Component[]
): Promise<{ archivedCount: number; syncedCount: number }> {
  const existingSnap = await getDocs(collection(db, 'inventory'));
  const existingById = new Map<string, Component>();
  existingSnap.docs.forEach((d) => {
    existingById.set(d.id, { id: d.id, ...(d.data() as Omit<Component, 'id'>) });
  });

  const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, any>; merge?: boolean }> = [];
  let archivedCount = 0;

  // Archive any legacy non-C011..C056 / non-C057+ items (e.g. IIC-C1..IIC-C25) without deleting them
  for (const docSnap of existingSnap.docs) {
    const data = docSnap.data() as Component;
    const docIdUpper = docSnap.id.trim().toUpperCase();
    const codeUpper = (data.code || '').trim().toUpperCase();
    const isMasterOrFuture =
      Boolean(MASTER_INVENTORY_BY_ID[docIdUpper]) || /^C0(?:5[7-9]|[6-9]\d)|^C[1-9]\d{2,}$/.test(docIdUpper || codeUpper);

    if (!isMasterOrFuture && !data.isArchived) {
      archivedCount += 1;
      ops.push({
        ref: docSnap.ref,
        data: {
          isArchived: true,
          active: false,
          updatedAt: Timestamp.now(),
        },
        merge: true,
      });
    }
  }

  // Fallback check from passed array if snapshot wasn't synced
  if (existingSnap.empty && existingInventory.length > 0) {
    for (const item of existingInventory) {
      if (!MASTER_INVENTORY_BY_ID[item.id] && !item.isArchived) {
        archivedCount += 1;
        ops.push({
          ref: doc(db, 'inventory', item.id),
          data: { isArchived: true, active: false, updatedAt: Timestamp.now() },
          merge: true,
        });
      }
    }
  }

  const now = Timestamp.now();
  for (const item of MASTER_INVENTORY) {
    const prev = existingById.get(item.id);
    const issued = Math.max(0, Number(prev?.issuedQuantity) || 0);
    const damaged = Math.max(0, Number(prev?.damagedQuantity) || 0);
    const total = item.totalQuantity;
    const available = total === null ? null : Math.max(0, total - issued - damaged);

    const payload: Record<string, any> = {
      id: item.id,
      code: item.code,
      name: item.name,
      category: item.category,
      storageLocation: item.storageLocation,
      description: item.description,
      specifications: item.specifications,
      applications: item.applications || [],
      operatingVoltage: item.operatingVoltage || null,
      outputType: item.outputType || null,
      communicationInterface: item.communicationInterface || null,
      compatibility: item.compatibility || null,
      totalQuantity: total,
      availableQuantity: available,
      issuedQuantity: issued,
      damagedQuantity: damaged,
      lowStockThreshold: item.lowStockThreshold,
      imageUrl: item.imageUrl,
      active: item.active,
      verificationStatus: item.verificationStatus,
      verificationNote: item.verificationNote || null,
      quantityBreakdown: item.quantityBreakdown || null,
      isArchived: false,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };

    ops.push({
      ref: doc(db, 'inventory', item.id),
      data: payload,
      merge: true,
    });
  }

  // Commit in chunks of 400 (safely below Firestore's 500 writes/batch limit)
  for (let i = 0; i < ops.length; i += 400) {
    const chunk = ops.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.set(op.ref, op.data, { merge: op.merge !== false });
    }
    await batch.commit();
  }

  return { archivedCount, syncedCount: MASTER_INVENTORY.length };
}

