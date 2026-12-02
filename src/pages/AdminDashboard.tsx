import { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { collection, query, getDocs, doc, writeBatch, where, Timestamp, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Transaction, Component, ProjectCode, ProjectFaculty, IssueRequest, IssueRequestItem, ComponentVerificationStatus } from '@/types';
import { 
  Plus, 
  Search, 
  CheckCircle2, 
  AlertTriangle, 
  Cpu, 
  Radio, 
  Layers, 
  Package, 
  X, 
  Boxes,
  ArrowRightLeft,
  QrCode,
  Users,
  GraduationCap,
  Trash2,
  UserCheck,
  Mail,
  Send,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  User,
  AlertCircle,
  Check,
  FileText,
  RotateCcw,
  XCircle,
  Maximize2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import GenerateCodeModal from '@/components/GenerateCodeModal';
import SearchCodeModal from '@/components/SearchCodeModal';
import IssueToStudentModal from '@/components/IssueToStudentModal';
import NotificationsModal from '@/components/NotificationsModal';
import IssueInvoiceModal from '@/components/IssueInvoiceModal';
import ImageUploadField from '@/components/ImageUploadField';
import ComponentSpecsModal from '@/components/ComponentSpecsModal';
import { getDueDateStatus, checkAndAutoSendDueDateNotifications, deleteProjectCodeRecord, computeNextComponentCode, syncMasterInventoryCatalogue, cleanForFirestore } from '@/lib/projectCodeService';
import { MASTER_INVENTORY, hasMissingQuantity, isComponentActive, VERIFICATION_STATUS_META } from '@/data/masterInventory';

function formatSpecsToText(specs?: Record<string, string>): string {
  if (!specs) return '';
  return Object.entries(specs)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
}

function parseSpecsFromText(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0) {
      const k = line.slice(0, colonIdx).trim();
      const v = line.slice(colonIdx + 1).trim();
      if (k && v) result[k] = v;
    }
  }
  return result;
}
import { getEmailConfig, saveEmailConfig, sendTestEmail, notifyAdminOnIssue, DEFAULT_EMAIL_CONFIG, type EmailConfig } from '@/lib/emailService';
import { adminProcessIssueRequest, adminRejectIssueRequest } from '@/lib/issueRequestService';
import { useSEO } from '@/hooks/useSEO';

export default function AdminDashboard() {
  useSEO({
    title: 'Admin Console | Vinner Lab — VIT Innovation & Startup Lab',
    noindex: true
  });

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'inventory';
  
  const setActiveTab = (tab: string) => {
    if (tab === 'inventory') {
      setSearchParams({});
    } else {
      setSearchParams({ tab });
    }
  };

  const { profile } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [inventory, setInventory] = useState<Component[]>([]);
  const [projectCodes, setProjectCodes] = useState<ProjectCode[]>([]);
  const [loading, setLoading] = useState(true);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending_verification'>('all');
  const [sortBy, setSortBy] = useState<'code_asc' | 'available_desc' | 'name' | 'low_stock'>('code_asc');
  const [previewComponent, setPreviewComponent] = useState<Component | null>(null);
  const [isSyncingCatalogue, setIsSyncingCatalogue] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const autoSyncAttemptedRef = useRef(false);
  
  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editComponent, setEditComponent] = useState<Component | null>(null);
  const [editSpecsText, setEditSpecsText] = useState('');
  const [newComponent, setNewComponent] = useState({ 
    code: '',
    name: '', 
    category: 'Microcontrollers', 
    storageLocation: 'Rack-MIC',
    description: '', 
    specificationsText: '',
    quantity: 1, 
    threshold: 2,
    imageUrl: ''
  });
  const [isSeeding, setIsSeeding] = useState(false);

  const handleOpenAddModal = () => {
    setNewComponent({ 
      code: computeNextComponentCode(inventory),
      name: '', 
      category: 'Microcontrollers', 
      storageLocation: 'Rack-MIC',
      description: '', 
      specificationsText: '',
      quantity: 1, 
      threshold: 2,
      imageUrl: ''
    });
    setShowAddModal(true);
  };

  const handleOpenEditModal = (comp: Component) => {
    setEditComponent({ ...comp });
    setEditSpecsText(formatSpecsToText(comp.specifications));
    setShowEditModal(true);
  };

  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [checkoutData, setCheckoutData] = useState({ component: null as Component | null, regNumber: '', quantity: 1, days: 7 });

  // Project Code & Search Modals
  const [showGenerateCodeModal, setShowGenerateCodeModal] = useState(false);
  const [showSearchCodeModal, setShowSearchCodeModal] = useState(false);
  const [showIssueToStudentModal, setShowIssueToStudentModal] = useState(false);
  const [searchModalInitialCode, setSearchModalInitialCode] = useState('');
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [selectedReqForInvoice, setSelectedReqForInvoice] = useState<IssueRequest | null>(null);

  // Delete team state
  const [teamToDelete, setTeamToDelete] = useState<ProjectCode | null>(null);
  const [isDeletingTeam, setIsDeletingTeam] = useState(false);
  const [deleteSuccessMsg, setDeleteSuccessMsg] = useState('');

  // Email Notification Settings State
  const [emailConfig, setEmailConfig] = useState<EmailConfig>(DEFAULT_EMAIL_CONFIG);
  const [isSavingEmailConfig, setIsSavingEmailConfig] = useState(false);
  const [isSendingTestEmail, setIsSendingTestEmail] = useState(false);
  const [testEmailFeedback, setTestEmailFeedback] = useState<{ success: boolean; message: string } | null>(null);
  const [emailSuccessMsg, setEmailSuccessMsg] = useState('');
  const [showAdvancedWebhook, setShowAdvancedWebhook] = useState(false);

  useEffect(() => {
    getEmailConfig().then(cfg => setEmailConfig(cfg));
  }, []);

  const handleSaveEmailConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingEmailConfig(true);
    try {
      await saveEmailConfig(emailConfig);
      setEmailSuccessMsg('Email alert configuration saved successfully!');
      setTimeout(() => setEmailSuccessMsg(''), 4000);
    } catch (err: any) {
      alert("Failed to save email settings: " + err.message);
    } finally {
      setIsSavingEmailConfig(false);
    }
  };

  const handleTriggerTestEmail = async () => {
    setIsSendingTestEmail(true);
    setTestEmailFeedback(null);
    try {
      const res = await sendTestEmail(emailConfig.recipientEmail);
      setTestEmailFeedback(res);
      if (res.success) {
        setEmailSuccessMsg(`Test email delivered to ${emailConfig.recipientEmail}! Check your inbox.`);
        setTimeout(() => setEmailSuccessMsg(''), 5000);
      }
    } catch (err: any) {
      setTestEmailFeedback({ success: false, message: err.message || 'Error sending test email' });
    } finally {
      setIsSendingTestEmail(false);
    }
  };

  const handleConfirmDeleteTeam = async () => {
    if (!teamToDelete) return;
    setIsDeletingTeam(true);
    try {
      await deleteProjectCodeRecord(teamToDelete.code);
      setDeleteSuccessMsg(`Project team ${teamToDelete.code} was successfully deleted.`);
      setTimeout(() => setDeleteSuccessMsg(''), 4000);
      setTeamToDelete(null);
    } catch (err: any) {
      console.error("Error deleting project team:", err);
      alert(err.message || "Failed to delete team.");
    } finally {
      setIsDeletingTeam(false);
    }
  };

  // Issue Requests State & Handlers
  const [issueRequests, setIssueRequests] = useState<IssueRequest[]>([]);
  const [requestFilter, setRequestFilter] = useState<'all' | 'pending' | 'approved' | 'partially_issued' | 'completed' | 'rejected'>('all');
  const [reqSearchQuery, setReqSearchQuery] = useState('');
  const [reqEditedItems, setReqEditedItems] = useState<Record<string, IssueRequestItem[]>>({});
  const [reqAdminNotes, setReqAdminNotes] = useState<Record<string, string>>({});
  const [processingReqId, setProcessingReqId] = useState<string | null>(null);
  const [rejectingReq, setRejectingReq] = useState<IssueRequest | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [requestSuccessMsg, setRequestSuccessMsg] = useState('');

  const getItemsForReq = (req: IssueRequest): IssueRequestItem[] => {
    return reqEditedItems[req.id] || req.items;
  };

  const handleAdjustReqItemQty = (req: IssueRequest, componentId: string, newQty: number) => {
    const currentItems = getItemsForReq(req);
    const updated = currentItems.map(it => {
      if (it.componentId === componentId) {
        return { ...it, approvedQuantity: Math.max(1, newQty) };
      }
      return it;
    });
    setReqEditedItems(prev => ({ ...prev, [req.id]: updated }));
  };

  const handleRemoveReqItem = (req: IssueRequest, componentId: string) => {
    const currentItems = getItemsForReq(req);
    if (currentItems.length <= 1) {
      alert("A request must contain at least 1 component. If declining the whole request, click Decline Request.");
      return;
    }
    const updated = currentItems.filter(it => it.componentId !== componentId);
    setReqEditedItems(prev => ({ ...prev, [req.id]: updated }));
  };

  const handleAdminApproveReq = async (req: IssueRequest) => {
    setProcessingReqId(req.id);
    try {
      const itemsToApprove = getItemsForReq(req);
      const notes = reqAdminNotes[req.id] ?? req.adminNotes ?? '';
      await adminProcessIssueRequest({
        requestId: req.id,
        approvedItems: itemsToApprove,
        adminNotes: notes,
        adminId: profile?.uid || 'admin',
        adminName: profile?.name || 'Administrator'
      });
      setRequestSuccessMsg(`Issue Request ${req.requestCode} has been approved! The student can now present their Pickup QR pass.`);
      setTimeout(() => setRequestSuccessMsg(''), 5000);
    } catch (err: any) {
      alert(err.message || 'Failed to approve request.');
    } finally {
      setProcessingReqId(null);
    }
  };

  const handleAdminConfirmReject = async () => {
    if (!rejectingReq) return;
    setProcessingReqId(rejectingReq.id);
    try {
      await adminRejectIssueRequest({
        requestId: rejectingReq.id,
        reason: rejectReasonInput.trim() || 'Declined by Administrator',
        adminId: profile?.uid || 'admin',
        adminName: profile?.name || 'Administrator'
      });
      setRequestSuccessMsg(`Issue Request ${rejectingReq.requestCode} was declined.`);
      setTimeout(() => setRequestSuccessMsg(''), 5000);
      setRejectingReq(null);
      setRejectReasonInput('');
    } catch (err: any) {
      alert(err.message || 'Failed to decline request.');
    } finally {
      setProcessingReqId(null);
    }
  };

  useEffect(() => {
    setLoading(true);

    const txQuery = query(collection(db, 'transactions'));
    const unsubscribeTx = onSnapshot(txQuery, (snapshot) => {
      const txData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction));
      txData.sort((a, b) => (b.issueDate?.seconds || 0) - (a.issueDate?.seconds || 0));
      setTransactions(txData);
      setLoading(false);
      // Automatically check and dispatch notifications for nearing/overdue items
      checkAndAutoSendDueDateNotifications();
    }, (error) => {
      console.error("Error fetching transactions:", error);
      setLoading(false);
    });

    const requestsQuery = query(collection(db, 'issue_requests'));
    const unsubscribeRequests = onSnapshot(requestsQuery, (snapshot) => {
      const reqData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as IssueRequest));
      reqData.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setIssueRequests(reqData);
    }, (err) => {
      console.warn("Error fetching issue requests:", err);
    });

    const invQuery = query(collection(db, 'inventory'));
    const unsubscribeInv = onSnapshot(invQuery, (snapshot) => {
      let hadDiscrepancy = false;
      const batch = writeBatch(db);

      // Track existing items; preserve C011-C056 / C057+ codes and nullable quantities
      const existingList = snapshot.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Component, 'id'>) }));

      const invData = snapshot.docs
        .map(docSnap => {
          const data = docSnap.data() as Component;
          const isMissingQty = hasMissingQuantity(data);
          const total = isMissingQty ? null : Math.max(0, Number(data.totalQuantity) || 0);
          const issued = Math.max(0, Number(data.issuedQuantity) || 0);
          const damaged = Math.max(0, Number(data.damagedQuantity) || 0);
          
          const maxAllowed = total === null ? null : Math.max(0, total - issued - damaged);
          let safeAvailable: number | null =
            total === null || data.availableQuantity === null || data.availableQuantity === undefined
              ? null
              : Math.max(0, Number(data.availableQuantity) || 0);

          let componentCode = data.code ? data.code.trim().toUpperCase() : '';
          let docUpdated = false;
          const docUpdates: any = {};

          // Only auto-assign next C057+ code if component has no code at all
          if (!data.isArchived && !componentCode) {
            componentCode = computeNextComponentCode(existingList);
            docUpdates.code = componentCode;
            docUpdated = true;
          }

          // Invariant: Numeric available stock can never exceed totalQuantity or maxAllowed
          if (total !== null && maxAllowed !== null && safeAvailable !== null) {
            if (safeAvailable > total || safeAvailable > maxAllowed) {
              safeAvailable = Math.min(total, maxAllowed);
              docUpdates.availableQuantity = safeAvailable;
              docUpdated = true;
            }
          }

          if (docUpdated) {
            hadDiscrepancy = true;
            docUpdates.updatedAt = Timestamp.now();
            batch.update(docSnap.ref, docUpdates);
          }

          return {
            ...data,
            id: docSnap.id,
            code: componentCode,
            totalQuantity: total,
            availableQuantity: safeAvailable,
            issuedQuantity: issued,
            damagedQuantity: damaged
          } as Component;
        })
        .filter(item => !item.isArchived);

      if (hadDiscrepancy) {
        batch.commit().catch(err => console.warn("Auto-healed inventory stock count/code discrepancy:", err));
      }

      // One-time automatic sync whenever master catalogue entries (e.g. C057–C063) or legacy migrations are missing
      const existingIds = new Set(invData.map(i => (i.code || i.id).trim().toUpperCase()));
      const missingMasterEntries = MASTER_INVENTORY.some(m => !existingIds.has(m.id.toUpperCase()));
      const hasLegacyActive = invData.some(i => (i.code || '').toUpperCase().startsWith('IIC-C'));
      if ((hasLegacyActive || missingMasterEntries) && !autoSyncAttemptedRef.current) {
        autoSyncAttemptedRef.current = true;
        syncMasterInventoryCatalogue(invData)
          .then(({ archivedCount, syncedCount }) => {
            setSyncNotice(`Synced ${syncedCount} master inventory slots (C011–C063)${archivedCount > 0 ? ` and archived ${archivedCount} legacy entries` : ''} while preserving all historical transactions.`);
          })
          .catch(err => console.warn('Auto master inventory migration skipped:', err));
      }

      setInventory(invData);
    });

    const codesQuery = query(collection(db, 'project_codes'));
    const unsubscribeCodes = onSnapshot(codesQuery, (snapshot) => {
      const codesData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ProjectCode));
      codesData.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setProjectCodes(codesData);
    }, (error) => {
      console.warn("Error fetching project codes:", error);
    });

    return () => {
      unsubscribeTx();
      unsubscribeRequests();
      unsubscribeInv();
      unsubscribeCodes();
    };
  }, []);

  const handleSeedInventory = async () => {
    setIsSeeding(true);
    setIsSyncingCatalogue(true);
    try {
      const { archivedCount, syncedCount } = await syncMasterInventoryCatalogue(inventory);
      setSyncNotice(`Synced ${syncedCount} master inventory components (C011–C063)${archivedCount > 0 ? ` and archived ${archivedCount} legacy items` : ''}. Historical loans and student records remain intact.`);
    } catch (e) {
      console.error(e);
      alert("Failed to sync master inventory catalogue");
    } finally {
      setIsSeeding(false);
      setIsSyncingCatalogue(false);
    }
  };

  const handleToggleComponentActive = async (item: Component) => {
    const currentlyActive = isComponentActive(item);
    if (!currentlyActive && hasMissingQuantity(item)) {
      alert(`Please open Edit on ${item.code || item.name} and enter the confirmed stock quantity before activating.`);
      handleOpenEditModal(item);
      return;
    }
    try {
      const nextActive = !currentlyActive;
      const updates: Record<string, any> = {
        active: nextActive,
        updatedAt: Timestamp.now(),
      };
      if (nextActive && item.verificationStatus && item.verificationStatus !== 'verified') {
        updates.verificationStatus = 'verified';
        updates.verificationNote = null;
      }
      await updateDoc(doc(db, 'inventory', item.id), updates);
    } catch {
      alert("Error updating component activation state");
    }
  };

  const handleAddComponent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const assignedCode = (newComponent.code?.trim() || computeNextComponentCode(inventory)).toUpperCase();
      const codeMatch = /^C(\d{3,})$/.exec(assignedCode);
      if (!codeMatch) {
        alert('Component ID must follow the format C064, C065, etc.');
        return;
      }
      const codeNum = parseInt(codeMatch[1], 10);
      if (codeNum >= 1 && codeNum <= 10) {
        alert('Component IDs C001–C010 are reserved for pending legacy records. Please use C064 onwards.');
        return;
      }
      const duplicateExists = inventory.some(
        (i) => i.id.toUpperCase() === assignedCode || (i.code || '').toUpperCase() === assignedCode
      );
      if (duplicateExists) {
        alert(`Component ID ${assignedCode} already exists. Please use a unique ID (suggested: ${computeNextComponentCode(inventory)}).`);
        return;
      }

      const batch = writeBatch(db);
      const docRef = doc(db, 'inventory', assignedCode);
      const specs = parseSpecsFromText(newComponent.specificationsText);

      batch.set(docRef, cleanForFirestore({
        id: assignedCode,
        code: assignedCode,
        name: newComponent.name.trim(),
        category: newComponent.category.trim(),
        storageLocation: newComponent.storageLocation.trim() || `Rack-${newComponent.category.slice(0, 3).toUpperCase()}`,
        description: newComponent.description.trim(),
        specifications: specs,
        imageUrl: newComponent.imageUrl || '',
        totalQuantity: Number(newComponent.quantity),
        availableQuantity: Number(newComponent.quantity),
        issuedQuantity: 0,
        lowStockThreshold: Number(newComponent.threshold),
        active: true,
        verificationStatus: 'verified',
        isArchived: false,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      }));
      await batch.commit();
      setShowAddModal(false);
      setNewComponent({ code: '', name: '', category: 'Microcontrollers', storageLocation: 'Rack-MIC', description: '', specificationsText: '', quantity: 1, threshold: 2, imageUrl: '' });
    } catch {
      alert("Error adding component");
    }
  };

  const handleEditComponent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editComponent) return;
    try {
      const batch = writeBatch(db);
      const docRef = doc(db, 'inventory', editComponent.id);
      const isMissing = editComponent.verificationStatus === 'quantity_missing' || editComponent.totalQuantity === null;

      let newTotal: number | null = null;
      let safeAvailable: number | null = null;

      if (!isMissing) {
        newTotal = Math.max(1, Number(editComponent.totalQuantity));
        const currentItem = inventory.find(i => i.id === editComponent.id);
        const currentIssued = Math.max(0, currentItem?.issuedQuantity || 0);
        const currentDamaged = Math.max(0, currentItem?.damagedQuantity || 0);

        const inputAvailable = editComponent.availableQuantity !== null && editComponent.availableQuantity !== undefined
          ? Number(editComponent.availableQuantity)
          : newTotal;

        const maxAllowed = Math.max(0, newTotal - currentIssued - currentDamaged);
        safeAvailable = Math.max(0, Math.min(newTotal, Math.min(maxAllowed, inputAvailable)));
      }

      const specs = parseSpecsFromText(editSpecsText);

      batch.update(docRef, {
        code: editComponent.code?.trim().toUpperCase() || editComponent.id,
        name: editComponent.name.trim(),
        category: editComponent.category.trim(),
        storageLocation: editComponent.storageLocation?.trim() || null,
        description: editComponent.description.trim(),
        specifications: specs,
        imageUrl: editComponent.imageUrl || '',
        totalQuantity: newTotal,
        availableQuantity: safeAvailable,
        lowStockThreshold: Number(editComponent.lowStockThreshold),
        active: isMissing ? false : editComponent.active !== false,
        verificationStatus: editComponent.verificationStatus || 'verified',
        verificationNote: editComponent.verificationNote?.trim() || null,
        updatedAt: Timestamp.now()
      });
      await batch.commit();
      setShowEditModal(false);
      setEditComponent(null);
    } catch {
      alert("Error updating component");
    }
  };

  const isOverdue = (date: any) => {
    if (!date) return false;
    const returnDate = date.toDate ? date.toDate() : new Date(date.seconds * 1000);
    return new Date() > returnDate;
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutData.component) return;
    try {
      const q = query(collection(db, 'users'), where('regNumber', '==', checkoutData.regNumber.toUpperCase()));
      const snap = await getDocs(q);
      if (snap.empty) return alert("Student with specified Registration Number was not found!");
      const student = snap.docs[0].data();

      if (checkoutData.component.active === false || hasMissingQuantity(checkoutData.component)) {
        return alert("This component is inactive or pending stock verification and cannot be issued yet.");
      }
      const curAvail = checkoutData.component.availableQuantity ?? 0;
      if (curAvail < checkoutData.quantity) return alert("Not enough available stock!");

      const batch = writeBatch(db);
      const txRef = doc(collection(db, 'transactions'));
      const expectedReturn = new Date();
      expectedReturn.setDate(expectedReturn.getDate() + checkoutData.days);
      
      batch.set(txRef, {
        id: txRef.id,
        componentId: checkoutData.component.id,
        componentCode: checkoutData.component.code || '',
        componentName: checkoutData.component.name,
        studentId: student.uid,
        studentName: student.name,
        studentRegNumber: student.regNumber,
        studentEmail: student.email || '',
        studentMobile: student.mobileNumber || '',
        studentCode: student.studentCode || '',
        quantity: checkoutData.quantity,
        status: 'Checked Out',
        issueDate: Timestamp.now(),
        expectedReturnDate: Timestamp.fromDate(expectedReturn)
      });

      const compRef = doc(db, 'inventory', checkoutData.component.id);
      batch.update(compRef, {
        availableQuantity: Math.max(0, curAvail - checkoutData.quantity),
        issuedQuantity: (checkoutData.component.issuedQuantity || 0) + checkoutData.quantity
      });

      await batch.commit();
      setShowCheckoutModal(false);

      // Automated email notification to admin upon issuance with complete student details
      notifyAdminOnIssue({
        studentName: student.name,
        studentRegNumber: student.regNumber,
        studentEmail: student.email,
        studentMobile: student.mobileNumber,
        studentCode: student.studentCode,
        componentCode: checkoutData.component.code,
        componentName: checkoutData.component.name,
        category: checkoutData.component.category,
        quantity: checkoutData.quantity,
        issueDate: new Date(),
        dueDate: expectedReturn,
        adminName: profile?.name || 'Lab Admin',
        transactionId: txRef.id
      }).catch(err => console.warn("Checkout email alert error:", err));
    } catch {
      alert("Error processing checkout");
    }
  };

  // Metrics
  const activeTransactions = transactions.filter(t => t.status !== 'Returned');
  const overdueCount = activeTransactions.filter(t => t.status === 'Overdue' || isOverdue(t.expectedReturnDate)).length;
  const availableUnits = inventory.reduce((a, b) => a + (b.active === false || b.availableQuantity == null ? 0 : b.availableQuantity), 0);
  const issuedUnits = inventory.reduce((a, b) => a + (b.issuedQuantity || 0), 0);

  // Filtered & sorted inventory (matching StudentDashboard Explore UI + Admin verification filters)
  const categories = useMemo(() => {
    const set = new Set<string>();
    inventory.forEach(i => {
      if (i.category && i.category.trim()) {
        set.add(i.category.trim());
      }
    });
    return Array.from(set).sort();
  }, [inventory]);

  const inventoryStats = useMemo(() => {
    const inStockCount = inventory.filter(c => !hasMissingQuantity(c) && (c.availableQuantity ?? 0) > 0).length;
    const outOfStockCount = inventory.filter(c => !hasMissingQuantity(c) && (c.availableQuantity ?? 0) <= 0).length;
    const pendingCount = inventory.filter(
      c => c.active === false || (c.verificationStatus && c.verificationStatus !== 'verified')
    ).length;
    const activeCount = inventory.filter(c => isComponentActive(c)).length;
    return { inStockCount, outOfStockCount, pendingCount, activeCount };
  }, [inventory]);

  const needsMasterSync = useMemo(() => {
    const hasLegacy = inventory.some(i => (i.code || '').toUpperCase().startsWith('IIC-C'));
    const masterIdsPresent = new Set(inventory.map(i => i.id.toUpperCase()));
    const missingAnyMaster = MASTER_INVENTORY.some(m => !masterIdsPresent.has(m.id));
    return hasLegacy || missingAnyMaster;
  }, [inventory]);

  const filteredInventory = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const result = inventory.filter(item => {
      const matchesSearch = !q ||
        item.name.toLowerCase().includes(q) ||
        (item.code && item.code.toLowerCase().includes(q)) ||
        (item.category || '').toLowerCase().includes(q) ||
        (item.description && item.description.toLowerCase().includes(q)) ||
        Object.values(item.specifications || {}).some(v => v.toLowerCase().includes(q)) ||
        item.id.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      if (statusFilter === 'active' && !isComponentActive(item)) return false;
      if (
        statusFilter === 'pending_verification' &&
        isComponentActive(item) &&
        (!item.verificationStatus || item.verificationStatus === 'verified')
      ) {
        return false;
      }

      if (categoryFilter !== 'all') {
        if ((item.category || '').toLowerCase() !== categoryFilter.toLowerCase()) {
          return false;
        }
      }

      const threshold = item.lowStockThreshold ?? 2;
      const missingQty = hasMissingQuantity(item);
      const avail = item.availableQuantity ?? 0;
      if (availabilityFilter === 'in_stock' && (missingQty || avail <= 0)) return false;
      if (availabilityFilter === 'low_stock' && (missingQty || avail <= 0 || avail > threshold)) return false;
      if (availabilityFilter === 'out_of_stock' && (missingQty || avail > 0)) return false;

      return true;
    });

    result.sort((a, b) => {
      if (sortBy === 'code_asc') {
        return (a.code || a.id).localeCompare(b.code || b.id);
      }
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'available_desc') return (b.availableQuantity ?? -1) - (a.availableQuantity ?? -1);
      if (sortBy === 'low_stock') return (a.availableQuantity ?? Number.MAX_SAFE_INTEGER) - (b.availableQuantity ?? Number.MAX_SAFE_INTEGER);
      return 0;
    });

    return result;
  }, [inventory, searchQuery, categoryFilter, availabilityFilter, statusFilter, sortBy]);

  const getComponentIcon = (category: string) => {
    switch (category.toLowerCase()) {
      case 'microcontrollers':
      case 'sbc':
        return <Cpu className="w-5 h-5 text-slate-700" />;
      case 'sensors':
        return <Radio className="w-5 h-5 text-slate-700" />;
      case 'modules':
        return <Layers className="w-5 h-5 text-slate-700" />;
      default:
        return <Boxes className="w-5 h-5 text-slate-700" />;
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-80">
        <div className="w-9 h-9 border-3 border-slate-900 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-12 font-sans">
      {/* 1. TOP WELCOME CARD (Exact Reference UI Style for Vinner Lab) */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100/90 text-slate-700 border border-slate-200/80 mb-3.5">
            <Cpu className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-slate-900 font-bold">Vinner Lab</span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-500 font-normal">Admin Management Console</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
            Welcome back, {profile?.name || 'Administrator'}
          </h1>

          <p className="text-xs sm:text-sm text-slate-500 mt-2 leading-relaxed">
            Manage laboratory hardware inventory, issue components to students, monitor active checkouts, and process returns.
          </p>

          {/* TWO BUTTONS BELOW WELCOME BACK */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 mt-4 pt-3.5 border-t border-slate-100">
            <button 
              onClick={() => setShowGenerateCodeModal(true)}
              className="px-4 sm:px-5 py-2.5 rounded-2xl bg-slate-900 hover:bg-black text-white text-xs sm:text-sm font-bold shadow-xs transition-all hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              Generate Code
            </button>

            <button 
              onClick={() => {
                setSearchModalInitialCode('');
                setShowSearchCodeModal(true);
              }}
              className="px-4 sm:px-5 py-2.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-950 border border-indigo-200/90 text-xs sm:text-sm font-bold shadow-2xs transition-all hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Search className="w-4 h-4 text-indigo-600" />
              Search Code
            </button>

            <button 
              onClick={() => {
                setShowIssueToStudentModal(true);
              }}
              className="px-4 sm:px-5 py-2.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-950 border border-emerald-200/90 text-xs sm:text-sm font-bold shadow-2xs transition-all hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <UserCheck className="w-4 h-4 text-emerald-600" />
              Issue to Student
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
          {inventory.length === 0 && (
            <button 
              onClick={handleSeedInventory} 
              disabled={isSeeding}
              className="px-4 py-2.5 rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-semibold text-xs transition-all shadow-2xs w-full sm:w-auto text-center"
            >
              {isSeeding ? 'Seeding...' : 'Seed Sample Catalog'}
            </button>
          )}

          <button 
            onClick={() => navigate('/admin/scan')}
            className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-full px-5 py-2.5 sm:py-3 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-2xs transition-all hover:scale-[1.01] active:scale-[0.99] whitespace-nowrap cursor-pointer w-full sm:w-auto"
          >
            <QrCode className="w-4 h-4 text-slate-700 shrink-0" />
            Scan Return QR
          </button>

          <button 
            onClick={handleOpenAddModal}
            className="bg-black hover:bg-neutral-800 text-white rounded-full px-5 py-2.5 sm:py-3 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-all hover:scale-[1.01] active:scale-[0.99] whitespace-nowrap cursor-pointer w-full sm:w-auto"
          >
            <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
            Add Lab Component
          </button>
        </div>
      </div>

      {deleteSuccessMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-2xl flex items-center justify-between text-xs font-semibold shadow-xs animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{deleteSuccessMsg}</span>
          </div>
          <button 
            onClick={() => setDeleteSuccessMsg('')} 
            className="text-emerald-500 hover:text-emerald-800 p-1 rounded-lg transition-colors cursor-pointer"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. STAT SUMMARY CARDS (Exact Reference UI Card Format) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: TOTAL COMPONENTS */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 tracking-wider uppercase">TOTAL INVENTORY</p>
            <p className="text-3xl font-extrabold text-slate-900 mt-1">{inventory.length}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-600 border border-slate-200/60 flex items-center justify-center">
            <Package className="w-5 h-5 stroke-[1.75]" />
          </div>
        </div>

        {/* Card 2: AVAILABLE UNITS */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-emerald-600 tracking-wider uppercase">AVAILABLE UNITS</p>
            <p className="text-3xl font-extrabold text-emerald-600 mt-1">{availableUnits}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-500 border border-emerald-200/60 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5 stroke-[1.75]" />
          </div>
        </div>

        {/* Card 3: CURRENTLY ISSUED */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-700 tracking-wider uppercase">CURRENTLY ISSUED</p>
            <p className="text-3xl font-extrabold text-slate-900 mt-1">{issuedUnits}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 border border-slate-200/60 flex items-center justify-center">
            <ArrowRightLeft className="w-5 h-5 stroke-[1.75]" />
          </div>
        </div>

        {/* Card 4: OVERDUE RETURNS */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-rose-600 tracking-wider uppercase">OVERDUE RETURNS</p>
            <p className={`text-3xl font-extrabold mt-1 ${overdueCount > 0 ? 'text-rose-600' : 'text-slate-900'}`}>{overdueCount}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 border border-slate-200/60 flex items-center justify-center">
            <AlertTriangle className={`w-5 h-5 stroke-[1.75] ${overdueCount > 0 ? 'text-rose-600' : 'text-slate-400'}`} />
          </div>
        </div>
      </div>

      {/* NAVIGATION PILL TABS */}
      <div className="flex items-center gap-2 pt-2 border-b border-slate-200/80 pb-3 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
        <button 
          onClick={() => setActiveTab('inventory')} 
          className={cn(
            "px-4 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5", 
            activeTab === 'inventory' 
              ? "bg-slate-900 text-white shadow-xs" 
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          <Cpu className="w-3.5 h-3.5" />
          Hardware Inventory ({inventory.length})
        </button>
        <button 
          onClick={() => setActiveTab('project_codes')} 
          className={cn(
            "px-4 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5", 
            activeTab === 'project_codes' 
              ? "bg-slate-900 text-white shadow-xs" 
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          <QrCode className="w-3.5 h-3.5 text-indigo-500" />
          Project Codes ({projectCodes.length})
        </button>
        <button 
          onClick={() => setActiveTab('requests')} 
          className={cn(
            "px-4 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5", 
            activeTab === 'requests' 
              ? "bg-slate-900 text-white shadow-xs" 
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          <Layers className="w-3.5 h-3.5 text-amber-500" />
          <span>Issue Requests</span>
          {issueRequests.filter(r => r.status === 'pending').length > 0 && (
            <span className="w-5 h-5 rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center animate-pulse">
              {issueRequests.filter(r => r.status === 'pending').length}
            </span>
          )}
        </button>
        <button 
          onClick={() => setActiveTab('transactions')} 
          className={cn(
            "px-4 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap", 
            activeTab === 'transactions' 
              ? "bg-slate-900 text-white shadow-xs" 
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          Active Checkouts ({activeTransactions.length})
        </button>
        <button 
          onClick={() => setActiveTab('history')} 
          className={cn(
            "px-4 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap", 
            activeTab === 'history' 
              ? "bg-slate-900 text-white shadow-xs" 
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          Audit History
        </button>
        <button 
          onClick={() => setActiveTab('mail')} 
          className={cn(
            "px-4 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5", 
            activeTab === 'mail' 
              ? "bg-slate-900 text-white shadow-xs" 
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          <Mail className="w-3.5 h-3.5 text-rose-500" />
          Mail Alerts
        </button>
      </div>

      {/* Success Notification Banner for Issue Requests */}
      {requestSuccessMsg && (
        <div className="bg-emerald-50 text-emerald-800 border border-emerald-200 p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{requestSuccessMsg}</span>
        </div>
      )}

      {/* TAB 1: HARDWARE INVENTORY (Editorial Showcase UI matching Student Explore Components) */}
      {activeTab === 'inventory' && (
        <div className="space-y-6">
          {syncNotice && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-3.5 rounded-2xl text-xs font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{syncNotice}</span>
              </div>
              <button type="button" onClick={() => setSyncNotice(null)} className="text-emerald-700 hover:text-emerald-900 cursor-pointer p-1">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {needsMasterSync && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 p-4 rounded-2xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Master Inventory Sync Ready (53 Slots: C011–C063)</span>
                </p>
                <p className="text-amber-800/90">
                  Syncs consolidated stock counts (C011–C056) and newly added modules (C057–C063) with local images, specs, and verification flags without affecting historical transactions.
                </p>
              </div>
              <button
                type="button"
                disabled={isSyncingCatalogue}
                onClick={handleSeedInventory}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
              >
                {isSyncingCatalogue ? 'Syncing C011–C063...' : 'Sync C011–C063 Catalogue'}
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pt-1">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">Lab Hardware Inventory</h2>
              <p className="text-xs text-slate-500 mt-0.5">Manage component stock (C011–C063 &amp; C064+), inspect specifications, verify pending items, and issue to students</p>
            </div>
            <span className="text-xs font-medium text-slate-500">
              Showing <strong className="text-slate-900">{filteredInventory.length}</strong> {filteredInventory.length === 1 ? 'Component' : 'Components'}
            </span>
          </div>

          {/* SEARCH & FILTERS BAR (Matching Student Explore UI + Admin Status Filter) */}
          <section className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs space-y-4">
            {/* Search Input Row */}
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search components by ID (C011–C063+), name, category, or specs..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-11 pr-10 py-3 sm:py-3.5 bg-slate-50 hover:bg-slate-100/60 focus:bg-white text-slate-900 text-sm sm:text-base rounded-2xl border border-slate-200/90 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all placeholder:text-slate-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Sort Selector */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider hidden md:inline">Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'code_asc' | 'available_desc' | 'name' | 'low_stock')}
                  className="py-3 px-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 cursor-pointer"
                >
                  <option value="code_asc">Component ID (C011 → C063+)</option>
                  <option value="available_desc">Availability (Highest first)</option>
                  <option value="name">Name (A to Z)</option>
                  <option value="low_stock">Low Stock (Needs Attention)</option>
                </select>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="space-y-2 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Categories
                </span>
                {(categoryFilter !== 'all' || availabilityFilter !== 'all' || statusFilter !== 'all' || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('all');
                      setAvailabilityFilter('all');
                      setStatusFilter('all');
                      setSearchQuery('');
                    }}
                    className="text-[11px] font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset all filters
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    categoryFilter === 'all'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200/70 text-slate-600'
                  }`}
                >
                  All Categories ({inventory.length})
                </button>
                {categories.map((cat) => {
                  const count = inventory.filter(c => c.category?.toLowerCase() === cat.toLowerCase()).length;
                  return (
                    <button
                      type="button"
                      key={cat}
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                        categoryFilter.toLowerCase() === cat.toLowerCase()
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200/70 text-slate-600'
                      }`}
                    >
                      {cat} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Availability & Verification Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0 mr-1">
                Status:
              </span>
              <button
                type="button"
                onClick={() => { setAvailabilityFilter('all'); setStatusFilter('all'); }}
                className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  availabilityFilter === 'all' && statusFilter === 'all'
                    ? 'bg-slate-800 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                All Items ({inventory.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'active' ? 'all' : 'active')}
                className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  statusFilter === 'active'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-700 bg-slate-100 hover:bg-slate-200/70'
                }`}
              >
                <span>Active Catalog ({inventoryStats.activeCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'pending_verification' ? 'all' : 'pending_verification')}
                className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  statusFilter === 'pending_verification'
                    ? 'bg-amber-600 text-white shadow-2xs'
                    : 'text-amber-800 bg-amber-50/70 hover:bg-amber-100/70 border border-amber-200/70'
                }`}
              >
                <AlertCircle className="w-3.5 h-3.5" />
                Pending Verification ({inventoryStats.pendingCount})
              </button>
              <button
                type="button"
                onClick={() => setAvailabilityFilter(availabilityFilter === 'in_stock' ? 'all' : 'in_stock')}
                className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  availabilityFilter === 'in_stock'
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'text-emerald-700 bg-emerald-50/60 hover:bg-emerald-100/60 border border-emerald-200/60'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                In Stock ({inventoryStats.inStockCount})
              </button>
              <button
                type="button"
                onClick={() => setAvailabilityFilter(availabilityFilter === 'low_stock' ? 'all' : 'low_stock')}
                className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  availabilityFilter === 'low_stock'
                    ? 'bg-amber-600 text-white shadow-2xs'
                    : 'text-amber-700 bg-amber-50/60 hover:bg-amber-100/60 border border-amber-200/60'
                }`}
              >
                <AlertCircle className="w-3.5 h-3.5" />
                Low Stock
              </button>
              <button
                type="button"
                onClick={() => setAvailabilityFilter(availabilityFilter === 'out_of_stock' ? 'all' : 'out_of_stock')}
                className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  availabilityFilter === 'out_of_stock'
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'text-rose-700 bg-rose-50/60 hover:bg-rose-100/60 border border-rose-200/60'
                }`}
              >
                <XCircle className="w-3.5 h-3.5" />
                Out of Stock ({inventoryStats.outOfStockCount})
              </button>
            </div>
          </section>

          {/* COMPONENT LISTINGS — EDITORIAL SHOWCASE CARDS */}
          {filteredInventory.length === 0 ? (
            <div className="py-16 text-center bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-6 space-y-3">
              <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
                <Package className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-800">No matching components found</h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                No items matched &quot;{searchQuery || categoryFilter}&quot;. Try adjusting your search query or filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
                  setAvailabilityFilter('all');
                  setStatusFilter('all');
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-black transition-colors cursor-pointer"
              >
                Clear all filters
              </button>
            </div>
          ) : (
            <div className="space-y-5 sm:space-y-6">
              {filteredInventory.map((item) => {
                const threshold = item.lowStockThreshold ?? 2;
                const missingQty = hasMissingQuantity(item);
                const avail = item.availableQuantity ?? 0;
                const total = item.totalQuantity ?? 0;
                const isActive = isComponentActive(item);
                const isOutOfStock = !missingQty && avail <= 0;
                const isLowStock = !missingQty && !isOutOfStock && avail <= threshold;
                const isInStock = !missingQty && avail > threshold;
                const issuedCount = item.issuedQuantity ?? Math.max(0, total - avail);
                const verMeta = item.verificationStatus ? VERIFICATION_STATUS_META[item.verificationStatus] : null;

                return (
                  <article
                    key={item.id}
                    className={`bg-white rounded-2xl sm:rounded-3xl border shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_12px_32px_rgba(0,0,0,0.07)] transition-all duration-300 overflow-hidden flex flex-col md:flex-row items-stretch group ${
                      isActive ? 'border-slate-200/80 hover:border-slate-300/90' : 'border-amber-200/90 bg-amber-50/15'
                    }`}
                  >
                    {/* LEFT COLUMN: COMPONENT HARDWARE PHOTO SHOWCASE */}
                    <div
                      onClick={() => setPreviewComponent(item)}
                      className="w-full md:w-72 lg:w-80 shrink-0 p-3.5 sm:p-5 flex flex-col justify-center bg-[#F9FAFB] md:border-r border-b md:border-b-0 border-slate-200/70 cursor-pointer"
                    >
                      <div className="relative w-full h-52 sm:h-60 md:h-56 rounded-2xl bg-white border border-slate-200/90 shadow-[0_4px_18px_rgba(0,0,0,0.05)] overflow-hidden flex items-center justify-center p-4 group/plate transition-all duration-300 group-hover:border-brand-300 group-hover:shadow-[0_8px_26px_rgba(80,117,193,0.15)]">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="w-full h-full object-contain group-hover/plate:scale-105 transition-transform duration-500 ease-out"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = '/logo.png';
                            }}
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-center p-4 space-y-2">
                            <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-center shadow-2xs text-slate-700 group-hover/plate:scale-110 transition-transform duration-300">
                              {getComponentIcon(item.category)}
                            </div>
                            <div>
                              <span className="text-xs font-bold text-slate-800 block">{item.category || 'Hardware'}</span>
                              <span className="text-[10px] text-slate-400 font-medium">Vinner Lab Certified</span>
                            </div>
                          </div>
                        )}

                        {/* Top-Left Category Badge */}
                        <div className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-white/95 backdrop-blur-md text-[10px] sm:text-[11px] font-bold text-slate-700 border border-slate-200/80 shadow-2xs flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-brand-500"></span>
                          <span>{item.category}</span>
                        </div>

                        {/* Bottom-Right Tap to Inspect Badge */}
                        <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-slate-900/80 backdrop-blur-xs text-white text-[10px] font-semibold opacity-0 group-hover/plate:opacity-100 transition-opacity duration-200 shadow-sm flex items-center gap-1">
                          <Maximize2 className="w-3 h-3" />
                          <span>Inspect</span>
                        </div>
                      </div>
                    </div>

                    {/* RIGHT COLUMN: EDITORIAL SHOWCASE + ADMIN CONTROLS */}
                    <div className="flex-1 flex flex-col justify-between p-4 sm:p-6 lg:p-7 min-w-0">
                      <div>
                        {/* 1. TOP SUBTITLE WITH DOT BULLETS + LIVE AVAILABILITY / VERIFICATION BADGE */}
                        <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
                          <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.22em] text-slate-400 flex-wrap">
                            <span>•</span>
                            <span className="text-slate-500">VINNER LAB</span>
                            <span>•</span>
                            <span className="text-slate-700">{item.category}</span>
                            <span>•</span>
                            <span className="text-slate-500">
                              {item.storageLocation || `Rack-${(item.category || 'LAB').slice(0, 3).toUpperCase()}`}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            {verMeta && item.verificationStatus !== 'verified' && (
                              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border shadow-2xs ${verMeta.badgeClass}`}>
                                <AlertCircle className="w-3 h-3" />
                                {verMeta.label}
                              </span>
                            )}
                            {!isActive && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300 shadow-2xs">
                                Inactive
                              </span>
                            )}
                            {missingQty ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 text-orange-800 border border-orange-200 shadow-2xs">
                                Pending Verification
                              </span>
                            ) : isInStock ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                In Stock
                              </span>
                            ) : isLowStock ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 shadow-2xs">
                                <AlertCircle className="w-3 h-3" />
                                Low Stock
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs">
                                <XCircle className="w-3 h-3" />
                                Unavailable
                              </span>
                            )}
                          </div>
                        </div>

                        {/* 2. WARM-TINTED BANNER BAND WITH BOLD SERIF TITLE */}
                        <div className="-mx-4 sm:-mx-6 lg:-mx-7 px-4 sm:px-6 lg:px-7 py-3 sm:py-3.5 my-2.5 bg-[#EDE8DF]/75 border-y border-[#DDD7CD] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex items-center gap-3 flex-wrap">
                            <h3
                              onClick={() => setPreviewComponent(item)}
                              className="font-serif text-2xl sm:text-3xl lg:text-[2.15rem] font-bold text-slate-900 group-hover:text-brand-800 transition-colors cursor-pointer tracking-tight leading-tight"
                            >
                              {item.name}
                            </h3>
                            {(item.code || item.id) && (
                              <span className="font-mono text-xs sm:text-sm font-bold px-2.5 py-0.5 rounded-lg bg-white/90 text-indigo-800 border border-indigo-200/90 shadow-2xs">
                                {item.code || item.id}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* 3. COMPONENT DESCRIPTION & VERIFICATION NOTE */}
                        <div className="mt-2.5 text-slate-600 text-xs sm:text-sm leading-relaxed space-y-1.5">
                          <p>
                            {item.description || 'Hardware resource registered in Vinner Lab inventory.'}
                          </p>
                          {item.verificationNote && (
                            <p className="text-[11px] font-medium text-amber-800 bg-amber-50/70 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                              Verification: {item.verificationNote}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* 4. STOCK METRICS & ADMIN ACTION STRIP */}
                      <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                          {/* Stock Status Details */}
                          <div>
                            {missingQty ? (
                              <div>
                                <p className="text-sm sm:text-base font-extrabold text-amber-700 flex items-center gap-1.5">
                                  <span>Quantity Pending Physical Verification</span>
                                </p>
                                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                                  Kept inactive until confirmed stock count is entered via Edit.
                                </p>
                              </div>
                            ) : isInStock ? (
                              <div>
                                <p className="text-sm sm:text-base font-extrabold text-emerald-700 flex items-center gap-1.5">
                                  <span>In Stock — {avail} units ready for issue</span>
                                </p>
                                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                                  {item.quantityBreakdown
                                    ? `Provisional combined count (${item.quantityBreakdown}). Confirm physical total when possible.`
                                    : 'Ready for immediate student checkout and project assignment.'}
                                </p>
                              </div>
                            ) : isLowStock ? (
                              <div>
                                <p className="text-sm sm:text-base font-extrabold text-amber-700 flex items-center gap-1.5">
                                  <span>Only {avail} units left in stock!</span>
                                </p>
                                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                                  High demand hardware item. Threshold set at {threshold} units.
                                </p>
                              </div>
                            ) : (
                              <div>
                                <p className="text-sm sm:text-base font-extrabold text-rose-700 flex items-center gap-1.5">
                                  <span>All {total} units currently issued</span>
                                </p>
                                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                                  Currently on loan to student teams. Auto-updates when returned.
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Action Buttons: View Specs + Edit + Activate/Deactivate + Issue to Student */}
                          <div className="flex items-center gap-2 flex-wrap shrink-0">
                            <button
                              type="button"
                              onClick={() => setPreviewComponent(item)}
                              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
                            >
                              View Specs
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(item)}
                              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleComponentActive(item)}
                              className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer shadow-2xs ${
                                isActive
                                  ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                                  : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {isActive ? 'Deactivate' : 'Confirm & Activate'}
                            </button>
                            <button
                              type="button"
                              disabled={!isActive || missingQty || avail <= 0}
                              onClick={() => { setCheckoutData({ component: item, regNumber: '', quantity: 1, days: 7 }); setShowCheckoutModal(true); }}
                              className="py-2 px-4 rounded-xl bg-slate-900 hover:bg-black disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                            >
                              Issue to Student
                            </button>
                          </div>
                        </div>

                        {/* Stock Metric Pills */}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-500 font-medium pt-1.5 border-t border-slate-50">
                          <span>Available: <strong className="text-slate-900 font-bold">{missingQty ? 'Pending Verification' : `${avail} units`}</strong></span>
                          <span>Issued: <strong className="text-slate-700 font-semibold">{issuedCount}</strong></span>
                          <span>
                            Total Lab Stock: <strong className="text-slate-700 font-semibold">{missingQty ? 'Pending Verification' : `${total} units`}</strong>
                            {item.quantityBreakdown ? ` (${item.quantityBreakdown})` : ''}
                          </span>
                          <span>Threshold: <strong className="text-slate-700 font-semibold">{threshold}</strong></span>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: PROJECT CODES (Team Hardware Authorizations) */}
      {activeTab === 'project_codes' && (
        <div className="space-y-4">
          {/* Success Banner if Team Deleted */}
          {deleteSuccessMsg && (
            <div className="bg-emerald-50 text-emerald-800 border border-emerald-200 p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{deleteSuccessMsg}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">Supervised Project Authorization Codes</h2>
              <p className="text-xs text-slate-500 mt-0.5">Faculty guides & registered student teams eligible for hardware loan checkouts</p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowGenerateCodeModal(true)}
                className="px-4 py-2 rounded-full bg-slate-900 hover:bg-black text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                Generate New Code
              </button>
              <button
                onClick={() => {
                  setSearchModalInitialCode('');
                  setShowSearchCodeModal(true);
                }}
                className="px-4 py-2 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-indigo-600" />
                Search & Issue Hardware
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {projectCodes.length === 0 ? (
              <div className="col-span-full py-16 text-center bg-white rounded-3xl border border-slate-200/80 p-8 space-y-3">
                <Package className="w-10 h-10 text-slate-300 mx-auto" />
                <h3 className="font-extrabold text-slate-900 text-base">No Project Codes Generated Yet</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Click "Generate Code" to create a new authorization code with verified Faculty & Students.
                </p>
                <button
                  onClick={() => setShowGenerateCodeModal(true)}
                  className="mt-2 px-5 py-2.5 rounded-full bg-slate-900 hover:bg-black text-white text-xs font-bold shadow-xs cursor-pointer inline-flex items-center gap-2"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  Generate First Code
                </button>
              </div>
            ) : (
              projectCodes.map((pc) => (
                <div key={pc.id} className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between hover:border-slate-300 transition-all">
                  <div className="space-y-4">
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-lg font-extrabold text-slate-900 tracking-wider">
                            {pc.code}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono">
                            {pc.codeType || (pc.code.startsWith('FSV') ? 'FSV' : 'SSV')}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Active
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                          AY {pc.academicYear} • Registered on {pc.createdAt ? new Date(pc.createdAt.seconds * 1000).toLocaleDateString() : 'N/A'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            setSearchModalInitialCode(pc.code);
                            setShowSearchCodeModal(true);
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Package className="w-3.5 h-3.5 text-emerald-300" />
                          Issue Hardware
                        </button>
                        <button
                          onClick={() => setTeamToDelete(pc)}
                          className="p-1.5 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 border border-slate-200/80 hover:border-red-200 transition-all cursor-pointer flex items-center justify-center"
                          title="Delete Project Team"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Faculty Details */}
                    <div className="space-y-1.5">
                      {([pc.faculty, pc.faculty2].filter(Boolean) as ProjectFaculty[]).map((fac, fIdx) => (
                        <div key={fIdx} className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/60 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
                              <GraduationCap className="w-4 h-4" />
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                                {pc.faculty2 ? `Faculty Advisor #${fIdx + 1}` : 'Faculty Advisor'}
                              </span>
                              <span className="font-bold text-slate-900">{fac.name}</span>
                            </div>
                          </div>
                          <div className="text-right text-[11px] font-mono text-slate-500">
                            <p>ID: {fac.employeeId}</p>
                            <p>📞 {fac.mobileNumber}</p>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Students List */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                          <Users className="w-3 h-3 text-slate-400" />
                          Student Team ({pc.students.length})
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {pc.students.map((student, idx) => (
                          <div key={idx} className="p-2.5 bg-slate-50/50 rounded-xl border border-slate-200/50 text-xs">
                            <p className="font-bold text-slate-800 leading-tight">{student.name}</p>
                            <p className="font-mono text-[10px] text-slate-500 mt-0.5">{student.regNumber}</p>
                            {student.mobileNumber && (
                              <p className="font-mono text-[10px] text-slate-400">📞 {student.mobileNumber}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Issued Hardware Summary under this code */}
                    {pc.issuedItems && pc.issuedItems.length > 0 ? (
                      <div className="pt-2 border-t border-slate-100">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                          Issued Components ({pc.issuedItems.length})
                        </span>
                        <div className="space-y-1.5">
                          {pc.issuedItems.map((item, itemIdx) => {
                            const status = getDueDateStatus(item.expectedReturnDate);
                            return (
                              <div key={itemIdx} className="flex items-center justify-between text-[11px] p-2 rounded-lg bg-slate-50 border border-slate-100">
                                <div>
                                  <strong className="text-slate-900">{item.componentName}</strong>
                                  <span className="text-slate-500 ml-1">x{item.quantity} (collected by {item.collectedByStudentName})</span>
                                </div>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  status.isOverdue ? 'bg-rose-100 text-rose-700' : status.isNearing ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                                }`}>
                                  {status.isOverdue ? 'Overdue' : `Due ${status.formattedDate}`}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 italic pt-2 border-t border-slate-100">
                        No hardware components issued under this code yet.
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ACTIVE CHECKOUTS */}
      {activeTab === 'transactions' && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">Active Hardware Checkouts</h2>
            <p className="text-xs text-slate-500 mt-0.5">Real-time custody tracking for hardware loaned to students</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeTransactions.length === 0 ? (
              <div className="col-span-full py-16 text-center bg-white rounded-2xl border border-slate-200/80">
                <p className="text-slate-500 text-sm">No active hardware checkouts currently logged.</p>
              </div>
            ) : (
              activeTransactions.map(tx => {
                const overdue = tx.status === 'Overdue' || isOverdue(tx.expectedReturnDate);
                return (
                  <div key={tx.id} className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base font-bold text-slate-900">{tx.componentName}</h3>
                            {tx.componentCode && (
                              <span className="font-mono text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded">
                                {tx.componentCode}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 font-medium flex items-center flex-wrap gap-1">
                            <span>Student: <strong className="text-slate-800">{tx.studentName}</strong> ({tx.studentRegNumber})</span>
                            {tx.studentCode && (
                              <span className="font-mono text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                {tx.studentCode}
                              </span>
                            )}
                          </p>
                        </div>
                        <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                          overdue 
                            ? 'border-rose-300 bg-rose-50 text-rose-700' 
                            : 'border-amber-300 bg-amber-50 text-amber-700'
                        }`}>
                          {overdue ? 'Overdue' : 'Checked Out'}
                        </span>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>Quantity: <strong className="text-slate-900">{tx.quantity} unit(s)</strong></span>
                        <span className="text-slate-300">•</span>
                        <span>Issued: {tx.issueDate ? new Date(tx.issueDate.seconds * 1000).toLocaleDateString() : 'N/A'}</span>
                        <span className="text-slate-300">•</span>
                        <span className={overdue ? 'text-rose-600 font-bold' : 'text-slate-700 font-semibold'}>
                          Due: {tx.expectedReturnDate ? new Date(tx.expectedReturnDate.seconds * 1000).toLocaleDateString() : 'N/A'}
                        </span>
                      </div>
                    </div>

                    <button 
                      onClick={() => navigate(`/admin/return-loan?id=${tx.id}`)}
                      className="w-full mt-4 py-2 px-3 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold transition-colors flex items-center justify-center gap-1 shadow-2xs cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Process Hardware Return
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: AUDIT HISTORY */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs">
          <h2 className="text-lg font-bold text-slate-900 tracking-tight mb-1">Hardware Return History</h2>
          <p className="text-xs text-slate-500 mb-6">Historical record of completed checkouts and verified returns</p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="px-5 py-3 font-semibold uppercase tracking-wider">Student</th>
                  <th className="px-5 py-3 font-semibold uppercase tracking-wider">Component</th>
                  <th className="px-5 py-3 font-semibold uppercase tracking-wider">Qty</th>
                  <th className="px-5 py-3 font-semibold uppercase tracking-wider">Returned Date</th>
                  <th className="px-5 py-3 font-semibold uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.filter(t => t.status === 'Returned').length === 0 ? (
                  <tr><td colSpan={5} className="px-5 py-8 text-center text-slate-400">No return history records yet.</td></tr>
                ) : transactions.filter(t => t.status === 'Returned').map(tx => (
                  <tr key={tx.id} className="hover:bg-slate-50/50">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-slate-900">{tx.studentName}</p>
                      <p className="text-[10px] text-slate-400">{tx.studentRegNumber}</p>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-800">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{tx.componentName}</span>
                        {tx.componentCode && (
                          <span className="font-mono text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded">
                            {tx.componentCode}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 font-semibold">{tx.quantity}</td>
                    <td className="px-5 py-3.5 text-slate-500 font-mono">
                      {tx.returnDate ? new Date(tx.returnDate.seconds * 1000).toLocaleDateString() : 'N/A'}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold border border-emerald-300 bg-emerald-50 text-emerald-700">
                        Returned
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: MAIL ALERTS & NOTIFICATIONS */}
      {activeTab === 'mail' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">Automated Email Notifications</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Configure recipient address and delivery preferences for automated hardware issuance and return alerts
            </p>
          </div>

          {emailSuccessMsg && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-2xl flex items-center justify-between text-xs font-semibold shadow-xs animate-in fade-in duration-200">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{emailSuccessMsg}</span>
              </div>
              <button onClick={() => setEmailSuccessMsg('')} className="text-emerald-500 hover:text-emerald-800 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Connected Webhook Status Banner */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Google Mail Relay Active</h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Connected & Verified
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automated notifications dispatched directly from your designated Google account.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleTriggerTestEmail}
              disabled={isSendingTestEmail}
              className="px-4 py-2.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-950 border border-indigo-200/90 text-xs font-bold shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0 disabled:opacity-50"
            >
              {isSendingTestEmail ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                  <span>Sending Test...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Send Test Email</span>
                </>
              )}
            </button>
          </div>

          {/* Test Feedback banner */}
          {testEmailFeedback && (
            <div className={`p-4 rounded-2xl text-xs font-medium border flex items-center gap-2 ${
              testEmailFeedback.success 
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200' 
                : 'bg-red-50 text-red-900 border-red-200'
            }`}>
              {testEmailFeedback.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{testEmailFeedback.message}</span>
            </div>
          )}

          {/* Configuration Form Card */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs">
            <form onSubmit={handleSaveEmailConfig} className="space-y-6">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span>Admin Recipient Email Address</span>
                  <span className="text-[10px] text-slate-400 font-normal">Custom address for lab alerts</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    required
                    type="email"
                    value={emailConfig.recipientEmail}
                    onChange={(e) => setEmailConfig({ ...emailConfig, recipientEmail: e.target.value })}
                    placeholder="e.g. vinnerlabiic@gmail.com, hod_ece@college.edu"
                    className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-200 bg-slate-50/50 text-xs sm:text-sm font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  This can be any email ID you choose (does not have to match your login credentials). All issuance and return alerts will be delivered here.
                </p>
              </div>

              {/* Google Apps Script Relay Engine - Hidden URL with Clean Status */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-200/80 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">Google Apps Script Relay Engine</span>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-full border border-emerald-200">
                          Active & Connected
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Automated institutional email dispatch powered by Google Apps Script relay.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAdvancedWebhook(prev => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-colors cursor-pointer self-start sm:self-auto shrink-0 shadow-2xs"
                  >
                    <span>{showAdvancedWebhook ? 'Hide Endpoint URL' : 'Configure Endpoint (Advanced)'}</span>
                    {showAdvancedWebhook ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Collapsed by default: reveals input only when clicked */}
                {showAdvancedWebhook && (
                  <div className="pt-3 border-t border-slate-200/80 animate-in fade-in duration-150 space-y-2">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between">
                      <span>Google Apps Script Webhook URL</span>
                      <span className="text-[10px] text-slate-400 font-normal">Advanced Endpoint</span>
                    </label>
                    <input
                      required
                      type="url"
                      value={emailConfig.webhookUrl}
                      onChange={(e) => setEmailConfig({ ...emailConfig, webhookUrl: e.target.value })}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-mono text-slate-700 focus:outline-none focus:ring-1 focus:ring-black"
                    />
                    <p className="text-[11px] text-slate-400">
                      Your deployed Google Web App script URL that executes the Gmail delivery relay.
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-3">
                <span className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Automated Event Triggers
                </span>

                <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50/60 border border-slate-200/80 cursor-pointer hover:bg-slate-50 transition-colors">
                  <input
                    type="checkbox"
                    checked={emailConfig.enableOnIssue}
                    onChange={(e) => setEmailConfig({ ...emailConfig, enableOnIssue: e.target.checked })}
                    className="w-4 h-4 mt-0.5 rounded text-black focus:ring-black cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      Hardware Issuance Alerts
                    </span>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      Sends an executive email summary with full student profile (Name, Reg No, Student Code, Email, Mobile, Project Code), component code, quantity, and due date whenever items are issued.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50/60 border border-slate-200/80 cursor-pointer hover:bg-slate-50 transition-colors">
                  <input
                    type="checkbox"
                    checked={emailConfig.enableOnReturn}
                    onChange={(e) => setEmailConfig({ ...emailConfig, enableOnReturn: e.target.checked })}
                    className="w-4 h-4 mt-0.5 rounded text-black focus:ring-black cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      Hardware Return Alerts
                    </span>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      Sends an official return verification receipt with returning student details, condition evaluation (Good/Damaged/Incomplete), and inspector notes upon verification.
                    </span>
                  </div>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={isSavingEmailConfig}
                  className="px-6 py-2.5 rounded-full bg-slate-900 hover:bg-black text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSavingEmailConfig ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span>Saving Settings...</span>
                    </>
                  ) : (
                    <span>Save Configuration</span>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Email Previews */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Official Dispatch: Hardware Issued</h4>
                </div>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Automated
                </span>
              </div>
              <div className="text-xs space-y-1.5 text-slate-600 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <p><strong>Subject:</strong> [Vinner Lab] Hardware Issued — [IIC-C1] ESP32-S3 Dev Board to Student Name (21BCE1001)</p>
                <div className="pt-2 border-t border-slate-200/70 space-y-1 text-[11px]">
                  <p>&bull; <strong>Component:</strong> [IIC-C1] ESP32-S3 Dev Board (Qty: 2 units)</p>
                  <p>&bull; <strong>Student:</strong> Student Full Name &bull; Reg: 21BCE1001</p>
                  <p>&bull; <strong>Student ID Code:</strong> IIC2026-27-0001</p>
                  <p>&bull; <strong>Contact:</strong> student@college.edu &bull; 📞 +91 98765 43210</p>
                  <p>&bull; <strong>Project Code:</strong> SSV2026-27-0001 (Faculty: Dr. A. Sharma)</p>
                  <p>&bull; <strong>Due Date:</strong> Scheduled Return in 60 Days</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Official Receipt: Hardware Returned</h4>
                </div>
                <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                  Automated
                </span>
              </div>
              <div className="text-xs space-y-1.5 text-slate-600 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <p><strong>Subject:</strong> [Vinner Lab] Hardware Return Verified — [IIC-C1] ESP32-S3 Dev Board (2 units, Condition: Good)</p>
                <div className="pt-2 border-t border-slate-200/70 space-y-1 text-[11px]">
                  <p>&bull; <strong>Returned Component:</strong> [IIC-C1] ESP32-S3 Dev Board</p>
                  <p>&bull; <strong>Returned Quantity:</strong> 2 unit(s) verified & restocked</p>
                  <p>&bull; <strong>Physical Condition:</strong> ✓ Good (Verified & Functional)</p>
                  <p>&bull; <strong>Student:</strong> Student Full Name (Reg: 21BCE1001 &bull; IIC2026-27-0001)</p>
                  <p>&bull; <strong>Contact:</strong> student@college.edu &bull; 📞 +91 98765 43210</p>
                  <p>&bull; <strong>Inspector Notes:</strong> "All pins intact, verified functional."</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: HARDWARE ISSUE REQUESTS CONSOLE */}
      {activeTab === 'requests' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">Hardware Issue Requests Console</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Review student & teacher requests, adjust approved quantities, delete unavailable components, and authorize pickup passes.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => navigate('/admin/scan-request')}
                className="px-4 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                <span>Scan Request QR Pass</span>
              </button>
            </div>
          </div>

          {/* Status Filter Tabs & Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {[
                { id: 'all', label: 'All Requests', count: issueRequests.length },
                { id: 'pending', label: 'Pending Review', count: issueRequests.filter(r => r.status === 'pending').length },
                { id: 'approved', label: 'Ready for Pickup', count: issueRequests.filter(r => r.status === 'approved').length },
                { id: 'partially_issued', label: 'Partially Issued', count: issueRequests.filter(r => r.status === 'partially_issued').length },
                { id: 'completed', label: 'Completed', count: issueRequests.filter(r => r.status === 'completed').length },
                { id: 'rejected', label: 'Declined', count: issueRequests.filter(r => r.status === 'rejected').length },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setRequestFilter(tab.id as any)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    requestFilter === tab.id
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={`ml-1.5 px-1.5 py-0.2 rounded-full text-[10px] ${
                    requestFilter === tab.id ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64 shrink-0">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search requester, code..."
                value={reqSearchQuery}
                onChange={(e) => setReqSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-full border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-black"
              />
            </div>
          </div>

          {/* Requests List */}
          {(() => {
            const filtered = issueRequests.filter(req => {
              if (requestFilter !== 'all' && req.status !== requestFilter) return false;
              if (reqSearchQuery.trim()) {
                const q = reqSearchQuery.toLowerCase();
                const matchesRequester = (req.requesterName || '').toLowerCase().includes(q) ||
                  (req.requesterRegNumber || '').toLowerCase().includes(q) ||
                  (req.recipientName || '').toLowerCase().includes(q) ||
                  (req.recipientRegNumber || '').toLowerCase().includes(q) ||
                  (req.requestCode || '').toLowerCase().includes(q) ||
                  (req.projectCode || '').toLowerCase().includes(q) ||
                  req.items.some(i => i.componentName.toLowerCase().includes(q));
                if (!matchesRequester) return false;
              }
              return true;
            });

            if (filtered.length === 0) {
              return (
                <div className="py-16 text-center bg-white rounded-3xl border border-slate-200/80 p-6 space-y-2">
                  <Package className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">No hardware issue requests found</p>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    {requestFilter === 'pending'
                      ? 'No requests are currently awaiting administrator review.'
                      : 'No issue requests match the selected filter or search query.'}
                  </p>
                </div>
              );
            }

            return (
              <div className="space-y-4">
                {filtered.map(req => {
                  const currentItems = getItemsForReq(req);
                  const isPending = req.status === 'pending';
                  const isApproved = req.status === 'approved';
                  const isPartial = req.status === 'partially_issued';
                  const isCompleted = req.status === 'completed';
                  const isRejected = req.status === 'rejected';

                  const isFacultyRequester = req.recipientType === 'faculty' || req.requesterRole === 'faculty';

                  return (
                    <div
                      key={req.id}
                      className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-4 hover:border-slate-300 transition-all"
                    >
                      {/* Top Bar */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="font-mono text-base font-extrabold text-slate-900 tracking-wider">
                            {req.requestCode}
                          </span>
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                            isPending
                              ? 'bg-amber-50 text-amber-700 border-amber-300'
                              : isApproved
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                              : isPartial
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-300'
                              : isCompleted
                              ? 'bg-slate-100 text-slate-700 border-slate-300'
                              : 'bg-rose-50 text-rose-700 border-rose-300'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${
                              isPending ? 'bg-amber-500 animate-pulse' : isApproved ? 'bg-emerald-500' : isPartial ? 'bg-indigo-500' : 'bg-slate-400'
                            }`}></span>
                            <span>
                              {isPending
                                ? 'Awaiting Admin Review'
                                : isApproved
                                ? 'Approved — Ready for Pickup'
                                : isPartial
                                ? 'Partially Issued'
                                : isCompleted
                                ? 'Fully Completed'
                                : 'Declined'}
                            </span>
                          </span>

                          {req.projectCode ? (
                            <span className="font-mono text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                              Code: {req.projectCode}
                            </span>
                          ) : (
                            <span className="font-mono text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                              Direct Issue
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-slate-400 font-mono">
                          {req.createdAt?.toDate ? req.createdAt.toDate().toLocaleString() : 'Recent'}
                        </div>
                      </div>

                      {/* Requester & Recipient Info */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50/70 p-3.5 rounded-2xl border border-slate-100 text-xs">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                            Recipient
                          </span>
                          <p className="font-extrabold text-slate-900 mt-0.5 flex items-center gap-1.5">
                            {isFacultyRequester ? (
                              <GraduationCap className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                            ) : (
                              <User className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            )}
                            <span>{req.recipientName || req.requesterName}</span>
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                            {isFacultyRequester ? 'Emp ID' : 'Reg'}: {req.recipientRegNumber || req.requesterRegNumber}
                          </p>
                        </div>

                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                            Contact Info
                          </span>
                          <p className="text-slate-700 mt-0.5">
                            {req.requesterEmail || 'No email registered'}
                          </p>
                          {req.requesterMobile && (
                            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                              📞 {req.requesterMobile}
                            </p>
                          )}
                        </div>

                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                            Project Purpose / Notes
                          </span>
                          <p className="text-slate-700 mt-0.5 italic line-clamp-2">
                            "{req.purposeNotes || 'Standard lab component issue request'}"
                          </p>
                        </div>
                      </div>

                      {/* Items List with Admin Authority to Reduce Count and Delete */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                          <span className="flex items-center gap-1.5">
                            <Package className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Requested Components ({currentItems.length})</span>
                          </span>
                          {isPending && (
                            <span className="text-[11px] text-amber-700 font-semibold bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                              Admin Authority: You can reduce count or delete items
                            </span>
                          )}
                        </div>

                        <div className="border border-slate-200/80 rounded-2xl overflow-hidden divide-y divide-slate-100 bg-white">
                          {currentItems.map((it) => {
                            const comp = inventory.find(c => c.id === it.componentId);
                            const approved = it.approvedQuantity ?? it.requestedQuantity;
                            const issued = it.issuedQuantity || 0;
                            const available = comp ? (comp.availableQuantity ?? 0) : 0;

                            return (
                              <div key={it.componentId} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                                <div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <strong className="text-slate-900 text-sm">{it.componentName}</strong>
                                    {it.componentCode && (
                                      <span className="font-mono text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.2 rounded">
                                        {it.componentCode}
                                      </span>
                                    )}
                                    <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">
                                      {it.category || 'Component'}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1 flex-wrap">
                                    <span>Requested: <strong className="text-slate-800">{it.requestedQuantity}</strong></span>
                                    <span>•</span>
                                    <span className={available > 0 ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
                                      Shelf Stock: {available} available
                                    </span>
                                    {!isPending && (
                                      <>
                                        <span>•</span>
                                        <span>Approved: <strong className="text-slate-800">{approved}</strong></span>
                                        <span>•</span>
                                        <span>Issued: <strong className="text-indigo-700 font-bold">{issued}</strong></span>
                                      </>
                                    )}
                                  </div>
                                </div>

                                {/* Editable Count and Delete Button if Pending */}
                                {isPending ? (
                                  <div className="flex items-center gap-2 self-end sm:self-center">
                                    <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200">
                                      <span className="text-[10px] uppercase font-bold text-slate-400 px-1.5">
                                        Approved Qty:
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleAdjustReqItemQty(req, it.componentId, approved - 1)}
                                        disabled={approved <= 1}
                                        className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center font-bold text-xs hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                                        title="Reduce Quantity"
                                      >
                                        -
                                      </button>
                                      <span className="w-8 text-center font-mono font-bold text-slate-900 text-sm">
                                        {approved}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleAdjustReqItemQty(req, it.componentId, approved + 1)}
                                        className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center font-bold text-xs hover:bg-slate-100 cursor-pointer"
                                        title="Increase Quantity"
                                      >
                                        +
                                      </button>
                                    </div>

                                    {/* Delete Component Button */}
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveReqItem(req, it.componentId)}
                                      className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors cursor-pointer"
                                      title="Delete Component from this request"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="text-right">
                                    <span className="font-bold text-slate-900 text-xs">
                                      {issued} of {approved} issued
                                    </span>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Admin Notes Section */}
                      {isPending ? (
                        <div>
                          <label className="text-[11px] font-bold text-slate-700 block mb-1">
                            Admin Remarks for Requester (Optional)
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Approved with reduced counts due to shelf availability."
                            value={reqAdminNotes[req.id] ?? req.adminNotes ?? ''}
                            onChange={(e) => setReqAdminNotes(prev => ({ ...prev, [req.id]: e.target.value }))}
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-black"
                          />
                        </div>
                      ) : req.adminNotes ? (
                        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs text-slate-600">
                          <strong className="text-slate-800">Admin Remarks:</strong> {req.adminNotes}
                        </div>
                      ) : null}

                      {/* Action Bar */}
                      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100">
                        <div className="text-[11px] text-slate-400">
                          {isPending && 'Clicking "Process Request" will generate the student pickup pass and notify them.'}
                          {isApproved && 'Approved. Student can present their QR pass to scan and receive hardware.'}
                          {isPartial && 'Partially checked out. Student can present QR pass again to collect remaining units.'}
                          {isCompleted && 'All approved components have been successfully checked out.'}
                          {isRejected && `Request was declined: "${req.rejectionReason || 'Stock unavailable'}"`}
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-auto">
                          {isPending && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingReq(req);
                                  setRejectReasonInput('');
                                }}
                                disabled={processingReqId === req.id}
                                className="px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                              >
                                Decline Request
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAdminApproveReq(req)}
                                disabled={processingReqId === req.id}
                                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                              >
                                {processingReqId === req.id ? (
                                  <>
                                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                    <span>Processing...</span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[3]" />
                                    <span>Process Request (Approve)</span>
                                  </>
                                )}
                              </button>
                            </>
                          )}

                          {(isApproved || isPartial || isCompleted) && (
                            <button
                              type="button"
                              onClick={() => setSelectedReqForInvoice(req)}
                              className="px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                              title="View, Print & Download official Handover Invoice PDF"
                            >
                              <FileText className="w-3.5 h-3.5 text-indigo-600" />
                              <span>Invoice PDF</span>
                            </button>
                          )}

                          {(isApproved || isPartial) && (
                            <>
                              <button
                                type="button"
                                onClick={() => navigate(`/admin/process-request?id=${req.id}`)}
                                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                              >
                                <Package className="w-3.5 h-3.5" />
                                <span>Open Handover Console</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate('/admin/scan-request')}
                                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                              >
                                <QrCode className="w-3.5 h-3.5 text-indigo-600" />
                                <span>Scan Student QR</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* MODAL: DECLINE REQUEST */}
      {rejectingReq && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-xl w-full max-w-md p-6 space-y-4 border border-slate-200/90 animate-in zoom-in-95 duration-150 font-sans">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-rose-600 font-bold text-sm">
                <AlertCircle className="w-5 h-5" />
                <span>Decline Issue Request</span>
              </div>
              <button
                onClick={() => setRejectingReq(null)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Are you sure you want to decline request <strong className="font-mono text-slate-900">{rejectingReq.requestCode}</strong> from {rejectingReq.requesterName}?
            </p>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Reason for Declining (Sent to Student / Teacher)
              </label>
              <textarea
                rows={3}
                placeholder="e.g. Components are currently reserved for classroom workshops or out of stock."
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-1 focus:ring-black"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setRejectingReq(null)}
                className="px-4 py-2 rounded-full border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAdminConfirmReject}
                disabled={processingReqId === rejectingReq.id}
                className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                {processingReqId === rejectingReq.id ? 'Declining...' : 'Confirm Decline'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: ADD COMPONENT (C057+ onwards) */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-xl w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden border border-slate-200/90 animate-in zoom-in-95 duration-150">
            <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">Add Lab Component</h3>
              <button onClick={() => setShowAddModal(false)} className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddComponent} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Component Name</label>
                <input required type="text" placeholder="e.g. ESP32-S3 Dev Board" value={newComponent.name} onChange={e => setNewComponent({...newComponent, name: e.target.value})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                    <span>Component ID</span>
                    <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-200">Auto C064+</span>
                  </label>
                  <input 
                    required 
                    type="text" 
                    placeholder="e.g. C064" 
                    value={newComponent.code} 
                    onChange={e => setNewComponent({...newComponent, code: e.target.value.toUpperCase()})} 
                    className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50/30 text-xs font-mono font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-600" 
                  />
                  <p className="text-[10px] text-slate-400 mt-1">C001–C010 reserved • New components increment automatically (C064+)</p>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Category</label>
                  <input required type="text" placeholder="Microcontrollers, Sensors" value={newComponent.category} onChange={e => setNewComponent({...newComponent, category: e.target.value})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Initial Units</label>
                  <input required type="number" min="1" value={newComponent.quantity} onChange={e => setNewComponent({...newComponent, quantity: Number(e.target.value)})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Low Threshold</label>
                  <input required type="number" min="0" value={newComponent.threshold} onChange={e => setNewComponent({...newComponent, threshold: Number(e.target.value)})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Rack / Location</label>
                  <input type="text" placeholder="Rack-MIC" value={newComponent.storageLocation} onChange={e => setNewComponent({...newComponent, storageLocation: e.target.value})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Description</label>
                <textarea rows={2} value={newComponent.description} onChange={e => setNewComponent({...newComponent, description: e.target.value})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Technical Specifications (Key: Value per line)</label>
                <textarea
                  rows={3}
                  placeholder={"Microcontroller: ESP32-S3\nOperating voltage: 3.3V\nInterface: USB-C, Wi-Fi, BLE"}
                  value={newComponent.specificationsText}
                  onChange={e => setNewComponent({...newComponent, specificationsText: e.target.value})}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs font-mono text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black"
                />
              </div>
              <ImageUploadField
                value={newComponent.imageUrl}
                onChange={(url) => setNewComponent(prev => ({ ...prev, imageUrl: url }))}
                label="Component Photo"
                helperText="Upload hardware photo or paste image link (e.g. /components/C057.jpg)."
              />
              <div className="pt-2 flex justify-end gap-2 shrink-0">
                <button type="button" onClick={() => setShowAddModal(false)} className="flex-1 sm:flex-initial px-4 py-2.5 rounded-full border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer">Cancel</button>
                <button type="submit" className="flex-1 sm:flex-initial px-5 py-2.5 rounded-full bg-black text-white text-xs font-semibold hover:bg-neutral-800 shadow-sm cursor-pointer">Save Component</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: EDIT COMPONENT */}
      {showEditModal && editComponent && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-xl w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden border border-slate-200/90 animate-in zoom-in-95 duration-150">
            <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">Edit Component ({editComponent.code || editComponent.id})</h3>
              <button onClick={() => setShowEditModal(false)} className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleEditComponent} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Name</label>
                <input required type="text" value={editComponent.name} onChange={e => setEditComponent({...editComponent, name: e.target.value})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Component ID</label>
                  <input 
                    type="text" 
                    placeholder="e.g. C011" 
                    value={editComponent.code || ''} 
                    onChange={e => setEditComponent({...editComponent, code: e.target.value.toUpperCase()})} 
                    className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50/30 text-xs font-mono font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-600" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Category</label>
                  <input required type="text" value={editComponent.category} onChange={e => setEditComponent({...editComponent, category: e.target.value})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Rack / Location</label>
                  <input type="text" value={editComponent.storageLocation || ''} onChange={e => setEditComponent({...editComponent, storageLocation: e.target.value})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" />
                </div>
              </div>

              {/* Verification & Activation Controls */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Verification &amp; Visibility</label>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editComponent.active !== false && editComponent.verificationStatus !== 'quantity_missing' && editComponent.totalQuantity !== null}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        if (checked && (editComponent.totalQuantity === null || editComponent.verificationStatus === 'quantity_missing')) {
                          setEditComponent({
                            ...editComponent,
                            totalQuantity: 1,
                            availableQuantity: 1,
                            verificationStatus: 'verified',
                            active: true
                          });
                        } else {
                          setEditComponent({
                            ...editComponent,
                            active: checked,
                            verificationStatus: checked ? 'verified' : (editComponent.verificationStatus || 'pending_confirmation')
                          });
                        }
                      }}
                      className="rounded border-slate-300"
                    />
                    <span>Active in Student Catalog</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Verification Status</label>
                    <select
                      value={editComponent.verificationStatus || 'verified'}
                      onChange={e => {
                        const status = e.target.value as ComponentVerificationStatus;
                        setEditComponent({
                          ...editComponent,
                          verificationStatus: status,
                          totalQuantity: status === 'quantity_missing' ? null : (editComponent.totalQuantity ?? 1),
                          availableQuantity: status === 'quantity_missing' ? null : (editComponent.availableQuantity ?? editComponent.totalQuantity ?? 1),
                          active: status === 'quantity_missing' || status === 'crossed_out' || status === 'pending_confirmation' ? false : editComponent.active
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                    >
                      <option value="verified">Verified</option>
                      <option value="provisional_sum">Provisional Sum (Confirm Total)</option>
                      <option value="crossed_out">Crossed Out (Inactive)</option>
                      <option value="quantity_missing">Quantity Missing</option>
                      <option value="pending_confirmation">Pending Confirmation</option>
                      <option value="needs_spec_verification">Needs Spec Verification</option>
                      <option value="needs_unit_verification">Needs Unit/Pack Verification</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Verification Note</label>
                    <input
                      type="text"
                      placeholder="Optional note..."
                      value={editComponent.verificationNote || ''}
                      onChange={e => setEditComponent({...editComponent, verificationNote: e.target.value})}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800"
                    />
                  </div>
                </div>
              </div>

              {editComponent.verificationStatus !== 'quantity_missing' && editComponent.totalQuantity !== null && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Total Quantity</label>
                    <input 
                      required 
                      type="number" 
                      min="1" 
                      value={editComponent.totalQuantity} 
                      onChange={e => {
                        const newTot = Math.max(1, Number(e.target.value));
                        setEditComponent({
                          ...editComponent, 
                          totalQuantity: newTot,
                          availableQuantity: Math.min(newTot, editComponent.availableQuantity ?? newTot)
                        });
                      }} 
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" 
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Available Stock (In Lab)</label>
                    <input 
                      required 
                      type="number" 
                      min="0" 
                      max={editComponent.totalQuantity} 
                      value={Math.min(editComponent.totalQuantity, editComponent.availableQuantity ?? editComponent.totalQuantity)} 
                      onChange={e => {
                        const val = Number(e.target.value);
                        setEditComponent({
                          ...editComponent, 
                          availableQuantity: Math.min(editComponent.totalQuantity ?? 0, Math.max(0, val))
                        });
                      }} 
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" 
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">Cannot exceed Total ({editComponent.totalQuantity})</span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Low Stock Threshold</label>
                <input required type="number" min="0" value={editComponent.lowStockThreshold} onChange={e => setEditComponent({...editComponent, lowStockThreshold: Number(e.target.value)})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Description</label>
                <textarea rows={2} value={editComponent.description} onChange={e => setEditComponent({...editComponent, description: e.target.value})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Technical Specifications (Key: Value per line)</label>
                <textarea
                  rows={4}
                  value={editSpecsText}
                  onChange={e => setEditSpecsText(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs font-mono text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black"
                />
              </div>
              <ImageUploadField
                value={editComponent.imageUrl}
                onChange={(url) => setEditComponent(prev => prev ? ({ ...prev, imageUrl: url }) : null)}
                label="Component Photo"
                helperText="Upload replacement hardware photo or update link."
              />
              <div className="pt-2 flex justify-end gap-2 shrink-0">
                <button type="button" onClick={() => setShowEditModal(false)} className="flex-1 sm:flex-initial px-4 py-2.5 rounded-full border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer">Cancel</button>
                <button type="submit" className="flex-1 sm:flex-initial px-5 py-2.5 rounded-full bg-black text-white text-xs font-semibold hover:bg-neutral-800 shadow-sm cursor-pointer">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: ISSUE / CHECKOUT TO STUDENT */}
      {showCheckoutModal && checkoutData.component && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-xl w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden border border-slate-200/90 animate-in zoom-in-95 duration-150">
            <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900">Issue Hardware</h3>
                <p className="text-xs text-slate-500">{checkoutData.component.name}</p>
              </div>
              <button onClick={() => setShowCheckoutModal(false)} className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCheckout} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Student Registration Number</label>
                <input required type="text" placeholder="e.g. 21BCE1042" value={checkoutData.regNumber} onChange={e => setCheckoutData({...checkoutData, regNumber: e.target.value})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 uppercase focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Quantity</label>
                  <input required type="number" min="1" max={checkoutData.component.availableQuantity ?? 0} value={checkoutData.quantity} onChange={e => setCheckoutData({...checkoutData, quantity: Number(e.target.value)})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Loan Duration (Days)</label>
                  <input required type="number" min="1" max="90" value={checkoutData.days} onChange={e => setCheckoutData({...checkoutData, days: Number(e.target.value)})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-black" />
                </div>
              </div>
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/60 text-xs text-slate-500">
                Available stock for loan: <strong className="text-slate-900">{checkoutData.component.availableQuantity ?? 0} units</strong>
              </div>
              <div className="pt-2 flex justify-end gap-2 shrink-0">
                <button type="button" onClick={() => setShowCheckoutModal(false)} className="flex-1 sm:flex-initial px-4 py-2.5 rounded-full border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer">Cancel</button>
                <button type="submit" className="flex-1 sm:flex-initial px-5 py-2.5 rounded-full bg-black text-white text-xs font-semibold hover:bg-neutral-800 shadow-sm cursor-pointer">Confirm Checkout</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: GENERATE PROJECT CODE */}
      <GenerateCodeModal
        isOpen={showGenerateCodeModal}
        onClose={() => setShowGenerateCodeModal(false)}
        onCodeCreated={(_newCode) => {
          // Switch to project_codes tab to see newly created code
          setActiveTab('project_codes');
        }}
      />

      {/* MODAL 5: SEARCH CODE & ISSUE HARDWARE */}
      <SearchCodeModal
        isOpen={showSearchCodeModal}
        onClose={() => setShowSearchCodeModal(false)}
        inventory={inventory}
        initialCode={searchModalInitialCode}
        onComponentIssued={() => {
          // Handled via Firestore onSnapshot
        }}
      />

      {/* MODAL 5B: ISSUE HARDWARE DIRECTLY TO STUDENT (NON-SSV/FSV) */}
      <IssueToStudentModal
        isOpen={showIssueToStudentModal}
        onClose={() => setShowIssueToStudentModal(false)}
        inventory={inventory}
        transactions={transactions}
        onComponentIssued={() => {
          // Handled via Firestore onSnapshot
        }}
      />

      {/* MODAL 6: NOTIFICATIONS */}
      <NotificationsModal
        isOpen={showNotificationsModal}
        onClose={() => setShowNotificationsModal(false)}
      />

      {/* MODAL 7: DELETE TEAM CONFIRMATION */}
      {teamToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Delete Project Team</h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">{teamToDelete.code}</p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Code Type:</span>
                <span className="font-bold font-mono text-slate-900">{teamToDelete.codeType || (teamToDelete.code.startsWith('FSV') ? 'FSV' : 'SSV')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Faculty Guide{teamToDelete.faculty2 ? 's' : ''}:</span>
                <span className="font-bold text-slate-900 text-right">
                  {([teamToDelete.faculty, teamToDelete.faculty2].filter(Boolean) as ProjectFaculty[]).map(f => `${f.name} (${f.employeeId})`).join(' & ')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Student Team:</span>
                <span className="font-bold text-slate-900">{teamToDelete.students.length} student(s)</span>
              </div>
              {teamToDelete.issuedItems && teamToDelete.issuedItems.length > 0 && (
                <div className="pt-2 border-t border-amber-200 text-amber-800 bg-amber-50 p-2.5 rounded-xl font-medium text-[11px] flex items-start gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    Warning: There are currently {teamToDelete.issuedItems.length} hardware component(s) checked out under this project code.
                  </span>
                </div>
              )}
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete this team? This action will remove the authorization code and student/faculty team registrations.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setTeamToDelete(null)}
                disabled={isDeletingTeam}
                className="px-4 py-2 rounded-full border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteTeam}
                disabled={isDeletingTeam}
                className="px-5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeletingTeam ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Team
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Official Handover Invoice & Slip Modal */}
      <IssueInvoiceModal
        request={selectedReqForInvoice}
        onClose={() => setSelectedReqForInvoice(null)}
      />

      {/* MODAL: FULL RESOLUTION PREVIEW & SPECS */}
      <ComponentSpecsModal
        component={previewComponent}
        onClose={() => setPreviewComponent(null)}
        footerActions={
          previewComponent ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const comp = previewComponent;
                  setPreviewComponent(null);
                  handleOpenEditModal(comp);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Edit Component
              </button>
              <button
                type="button"
                disabled={!isComponentActive(previewComponent) || hasMissingQuantity(previewComponent) || (previewComponent.availableQuantity ?? 0) <= 0}
                onClick={() => {
                  const comp = previewComponent;
                  setPreviewComponent(null);
                  setCheckoutData({ component: comp, regNumber: '', quantity: 1, days: 7 });
                  setShowCheckoutModal(true);
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold cursor-pointer shadow-xs"
              >
                Issue to Student
              </button>
            </div>
          ) : undefined
        }
      />
    </div>
  );
}
