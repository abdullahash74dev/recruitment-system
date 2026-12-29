import { useState, useEffect, useMemo, lazy, Suspense } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import TopBar from "@/components/TopBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Users, UserPlus, Phone, CheckCircle2, Download, LogOut, Search, Eye, BarChart3, Briefcase, FileText, ExternalLink, Plus, Pencil, Trash2, FolderOpen, Settings, Database, Archive, RotateCcw, Shield, Sparkles, Stethoscope, KeyRound, Tag } from "lucide-react";
import SiteLogo from "@/components/SiteLogo";
import { MAX_INLINE_IMAGE_SIZE, readImageAsDataUrl } from "@/lib/imageUpload";
import { Link, useNavigate } from "react-router-dom";
const CustomQuestionsSettings = lazy(() => import("@/components/Dashboard/CustomQuestionsSettings"));
import StorageImage from "@/components/StorageImage";
import ProjectLogo from "@/components/ProjectLogo";
import { Slider } from "@/components/ui/slider";
const DropdownOptionsSettings = lazy(() => import("@/components/Dashboard/DropdownOptionsSettings"));
const BrandingSettings = lazy(() => import("@/components/Dashboard/BrandingSettings"));
const BackupSettings = lazy(() => import("@/components/Dashboard/BackupSettings"));
const ScheduledBackups = lazy(() => import("@/components/Dashboard/ScheduledBackups"));
const ExternalBackupStatus = lazy(() => import("@/components/Dashboard/ExternalBackupStatus"));
const FormFieldsSettings = lazy(() => import("@/components/Dashboard/FormFieldsSettings"));
const SiteContentSettings = lazy(() => import("@/components/Dashboard/SiteContentSettings"));
const AnalyticsHub = lazy(() => import("@/components/Dashboard/AnalyticsHub"));
const ApplicantsImport = lazy(() => import("@/components/Dashboard/ApplicantsImport"));
const ApplicantsMappedImport = lazy(() => import("@/components/Dashboard/ApplicantsMappedImport"));
const ApplicantsDuplicateCleanup = lazy(() => import("@/components/Dashboard/ApplicantsDuplicateCleanup"));
const UIStylingSettings = lazy(() => import("@/components/Dashboard/UIStylingSettings"));
const JobPageSettings = lazy(() => import("@/components/Dashboard/JobPageSettings"));
const DeletePinSettings = lazy(() => import("@/components/Dashboard/DeletePinSettings"));
const TwoFactorSettings = lazy(() => import("@/components/Dashboard/TwoFactorSettings"));
const JobsExcelTools = lazy(() => import("@/components/Dashboard/JobsExcelTools"));
const SystemLog = lazy(() => import("@/components/Dashboard/SystemLog"));
const SystemHealth = lazy(() => import("@/components/Dashboard/SystemHealth"));
const TrashBin = lazy(() => import("@/components/Dashboard/TrashBin"));
const UserPermissionsDialog = lazy(() => import("@/components/Dashboard/UserPermissionsDialog"));
const ResetPasswordDialog = lazy(() => import("@/components/Dashboard/ResetPasswordDialog"));
const RejectionReasonsSettings = lazy(() => import("@/components/Dashboard/RejectionReasonsSettings"));
const JobAdvertisements = lazy(() => import("@/components/Dashboard/JobAdvertisements"));
const RecruitmentDashboard = lazy(() => import("@/components/Dashboard/Recruitment/RecruitmentDashboard"));
const ApplicantEmailDialog = lazy(() => import("@/components/Dashboard/ApplicantEmailDialog"));
const PhoneScreeningDialog = lazy(() => import("@/components/PhoneScreeningDialog"));
const PhoneScreeningSettingsPanel = lazy(() => import("@/components/PhoneScreeningSettingsPanel"));
const TalentExchangeAdminPanel = lazy(() => import("@/components/Dashboard/TalentExchangeAdminPanel"));
const ApplicantEmailHistory = lazy(() => import("@/components/Dashboard/ApplicantEmailHistory"));
const ApplicantResumeExtractionPanel = lazy(() => import("@/components/Dashboard/ApplicantResumeExtractionPanel"));
const TransferToRecruitmentDialog = lazy(() => import("@/components/Dashboard/TransferToRecruitmentDialog"));
const BulkSourceCorrectionDialog = lazy(() => import("@/components/Dashboard/BulkSourceCorrectionDialog"));
import ApplicantsAdvancedFilters, { AdvancedFilter, applyAdvancedFilters } from "@/components/Dashboard/ApplicantsAdvancedFilters";
import { Checkbox } from "@/components/ui/checkbox";
import { useUserPermissions } from "@/hooks/useUserPermissions";
const AiSystemDoctor = lazy(() => import("@/components/Dashboard/AiSystemDoctor"));
const SystemTests = lazy(() => import("@/components/Dashboard/SystemTests"));
const SecurityScanner = lazy(() => import("@/components/Dashboard/SecurityScanner"));
const InterviewScheduler = lazy(() => import("@/components/Dashboard/InterviewScheduler"));
const InterviewScorecards = lazy(() => import("@/components/Dashboard/InterviewScorecards"));
const OfferLetters = lazy(() => import("@/components/Dashboard/OfferLetters"));
const TalentPool = lazy(() => import("@/components/Dashboard/TalentPool"));
const JobRequisitions = lazy(() => import("@/components/Dashboard/JobRequisitions"));
const ReferralProgram = lazy(() => import("@/components/Dashboard/ReferralProgram"));
const SLADashboard = lazy(() => import("@/components/Dashboard/SLADashboard"));
const RecruiterAssignment = lazy(() => import("@/components/Dashboard/RecruiterAssignment"));
const OnboardingModule = lazy(() => import("@/components/Dashboard/OnboardingModule"));
const BudgetTracking = lazy(() => import("@/components/Dashboard/BudgetTracking"));
const GDPRTools = lazy(() => import("@/components/Dashboard/GDPRTools"));
const ClientRentalManagement = lazy(() => import("@/components/Dashboard/ClientRentalManagement"));
const PipelineAutomation = lazy(() => import("@/components/Dashboard/PipelineAutomation"));
const AssessmentsModule = lazy(() => import("@/components/Dashboard/AssessmentsModule"));
const MessagingCenter = lazy(() => import("@/components/Dashboard/MessagingCenter"));
const VideoInterviews = lazy(() => import("@/components/Dashboard/VideoInterviews"));
const JobBoardPublishing = lazy(() => import("@/components/Dashboard/JobBoardPublishing"));
const EmailTemplates = lazy(() => import("@/components/Dashboard/EmailTemplates"));
const IntegrationsHub = lazy(() => import("@/components/Dashboard/IntegrationsHub"));
const AiUsageMonitor = lazy(() => import("@/components/Dashboard/AiUsageMonitor").then(m => ({ default: m.AiUsageMonitor })));
const AiProviderSettings = lazy(() => import("@/components/Dashboard/AiProviderSettings"));
const ResumeExtractionSettings = lazy(() => import("@/components/Dashboard/ResumeExtractionSettings"));
const AiInsightsPanel = lazy(() => import("@/components/Dashboard/AiInsightsPanel"));
import NotificationsBell from "@/components/Dashboard/NotificationsBell";
const ExecutiveKPIs = lazy(() => import("@/components/Dashboard/ExecutiveKPIs"));
const ScheduledReports = lazy(() => import("@/components/Dashboard/ScheduledReports"));
const ReportBuilder = lazy(() => import("@/components/Dashboard/ReportBuilder"));
const SynonymsManager = lazy(() => import("@/components/Dashboard/SynonymsManager"));
const JobCategoriesManager = lazy(() => import("@/components/Dashboard/JobCategoriesManager"));
import { useDeletePin } from "@/components/DeletePinDialog";
import AINetworkBackground from "@/components/AINetworkBackground";
import AuroraBackground from "@/components/AuroraBackground";
import type { ApplicantEmailStatus } from "@/lib/applicantEmailTemplates";
import { STATUSES_WITH_EMAIL } from "@/lib/applicantEmailTemplates";
import { Mail, Activity, Bot, UserCog, Target, Globe, Menu, Palette, ListChecks, FlaskConical, CalendarDays, Star, FileCheck, Users2, UserPlus2, ClipboardList, Timer, UserCog2, GraduationCap, DollarSign, ShieldCheck, Zap, FileQuestion, MessageSquare, Video, Share2, MailPlus, Plug, Building2, PhoneCall } from "lucide-react";
import DashboardSidebar, { type DashboardNavGroup } from "@/components/Dashboard/DashboardSidebar";
import DashboardSidebarFuturistic from "@/components/Dashboard/DashboardSidebarFuturistic";
import { useTheme } from "@/contexts/ThemeContext";
import { useQueryClient } from "@tanstack/react-query";
import {
  type Applicant, type ApplicantListItem, type ApplicantStatus,
  fetchApplicantsByIds, useApplicantDetailQuery, useApplicantStatsQuery,
  useApplicantsQuery, useUpdateApplicantStatusMutation, useUpdateApplicantNotesMutation,
  useArchiveApplicantMutation, useRestoreApplicantMutation,
} from "@/hooks/queries/useApplicants";
import {
  type JobPosting,
  useJobPostingsQuery, useSaveJobPostingMutation, useDeleteJobPostingMutation, useToggleJobPostingActiveMutation,
} from "@/hooks/queries/useJobPostings";
import { useProjectsQuery, useSaveProjectMutation, useDeleteProjectMutation, useToggleProjectActiveMutation } from "@/hooks/queries/useProjects";
import { useProfilesQuery, useUserRolesQuery, invalidateUsersAndRoles } from "@/hooks/queries/useUsersAndRoles";
import { queryKeys } from "@/lib/queryKeys";

const STATUSES: ApplicantStatus[] = ["new", "reviewing", "phone_interview", "in_person_interview", "accepted", "hired", "rejected", "withdrawn"];
const ROLES = ["admin", "hr_manager", "recruitment_coordinator", "project_manager"] as const;

const STATUS_COLORS: Record<ApplicantStatus, string> = {
  new: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  reviewing: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200",
  phone_interview: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
  in_person_interview: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200",
  accepted: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
  hired: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200",
  rejected: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
  withdrawn: "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200",
};

const CHART_COLORS = ["#3b82f6", "#eab308", "#a855f7", "#6366f1", "#22c55e", "#10b981", "#ef4444", "#6b7280"];

// Small ring showing how much of a background fetch has landed so far (e.g. streaming in 45k+ rows).
const CircularProgress = ({ percent, size = 44 }: { percent: number; size?: number }) => {
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, percent)) / 100) * circumference;
  return (
    <svg width={size} height={size} className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" strokeOpacity={0.15} strokeWidth={stroke} />
      <circle
        cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" strokeWidth={stroke}
        strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        className="text-primary transition-[stroke-dashoffset] duration-300"
      />
      <text x="50%" y="50%" textAnchor="middle" dy="0.32em" className="text-[10px] font-semibold fill-current">
        {Math.round(percent)}%
      </text>
    </svg>
  );
};

const DashboardPage = () => {
  const { t, dir, lang } = useLanguage();
  const navigate = useNavigate();
  const { navStyle } = useTheme();
  const { permissions, hasPermission, role: currentUserRole, loading: permsLoading } = useUserPermissions();
  const { requestDelete } = useDeletePin();
  const queryClient = useQueryClient();
  const [dupCleanupOpen, setDupCleanupOpen] = useState(false);
  const { applicants, isLoading: applicantsLoading, loadProgress: applicantsLoadProgress, refetch: refetchApplicants } = useApplicantsQuery(lang);
  const updateApplicantStatusMutation = useUpdateApplicantStatusMutation();
  const updateApplicantNotesMutation = useUpdateApplicantNotesMutation();
  const archiveApplicantMutation = useArchiveApplicantMutation();
  const restoreApplicantMutation = useRestoreApplicantMutation();
  const { data: jobs = [] } = useJobPostingsQuery();
  const saveJobPostingMutation = useSaveJobPostingMutation();
  const deleteJobPostingMutation = useDeleteJobPostingMutation();
  const toggleJobPostingActiveMutation = useToggleJobPostingActiveMutation();
  const [searchTerm, setSearchTerm] = useState("");
  const [searchTermDebounced, setSearchTermDebounced] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [applicantsPage, setApplicantsPage] = useState(1);
  const [archivePage, setArchivePage] = useState(1);
  const [jobsSearch, setJobsSearch] = useState("");
  const [usersSearch, setUsersSearch] = useState("");
  const [projectsSearch, setProjectsSearch] = useState("");
  const [advFilters, setAdvFilters] = useState<AdvancedFilter[]>([]);
  const [aiSelectedIds, setAiSelectedIds] = useState<Set<string> | null>(null);
  const [aiSummary, setAiSummary] = useState("");
  const [selectedApplicant, setSelectedApplicant] = useState<ApplicantListItem | null>(null);
  // The list row is lean; the dialog shows the full record. List values win
  // for shared fields because status/notes edits patch the list first.
  const { data: detailApplicant } = useApplicantDetailQuery(selectedApplicant?.id);
  const viewApplicant: Applicant | null = selectedApplicant
    ? ({ ...(detailApplicant ?? {}), ...selectedApplicant } as Applicant)
    : null;
  const [editNotes, setEditNotes] = useState("");
  const [activeTab, setActiveTab] = useState("applicants");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem("akg-sidebar-collapsed") === "true"; }
    catch { return false; }
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    try { localStorage.setItem("akg-sidebar-collapsed", String(sidebarCollapsed)); }
    catch { /* ignore */ }
  }, [sidebarCollapsed]);

  // Debounce search so filtering a large applicants list doesn't recompute on every keystroke.
  useEffect(() => {
    const id = setTimeout(() => setSearchTermDebounced(searchTerm), 250);
    return () => clearTimeout(id);
  }, [searchTerm]);

  // Jump back to page 1 whenever the visible result set changes, so the pager never points past the end.
  useEffect(() => { setApplicantsPage(1); }, [searchTermDebounced, filterStatus, advFilters, aiSelectedIds]);
  useEffect(() => { setArchivePage(1); }, [searchTermDebounced]);

  // Job form state
  const [showJobForm, setShowJobForm] = useState(false);
  const [editingJob, setEditingJob] = useState<JobPosting | null>(null);
  const [jobForm, setJobForm] = useState({
    title_ar: "", title_en: "", description_ar: "", description_en: "",
    location: "الرياض، المملكة العربية السعودية", location_en: "Riyadh, Saudi Arabia",
    job_type: "دوام كامل", job_type_en: "Full-time",
    department: "", department_en: "", requirements_ar: "", requirements_en: "",
    is_active: true, nationality_required: "", nationality_required_en: "", vacancy_count: 1,
    experience_required_ar: "", experience_required_en: "",
    degree_required_ar: "", degree_required_en: "",
    additional_details_ar: "", additional_details_en: "",
  });

  // User form state
  const [showUserForm, setShowUserForm] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserName, setNewUserName] = useState("");
  const [newUserRole, setNewUserRole] = useState<string>("recruitment_coordinator");
  const { data: users = [] } = useProfilesQuery();
  const { data: userRoles = [] } = useUserRolesQuery();

  // Permissions dialog state
  const [permDialogUser, setPermDialogUser] = useState<{ id: string; name: string; role: string } | null>(null);
  const [resetPasswordUser, setResetPasswordUser] = useState<{ id: string; name: string } | null>(null);

  // Project form state
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const emptyProjectForm = {
    name_ar: "", name_en: "", description_ar: "", description_en: "", logo_url: "",
    logo_height: 64, logo_width: null as number | null, logo_fit: "contain",
    logo_radius: 12, logo_rotation: 0, logo_padding: 0,
    logo_bg_color: "" as string, logo_shadow: false, logo_border: false,
  };
  const [projectForm, setProjectForm] = useState(emptyProjectForm);
  const { data: projects = [] } = useProjectsQuery();
  const saveProjectMutation = useSaveProjectMutation();
  const deleteProjectMutation = useDeleteProjectMutation();
  const toggleProjectActiveMutation = useToggleProjectActiveMutation();

  // حوار إيميل المرشح (تأكيد + معاينة)
  const [emailDialog, setEmailDialog] = useState<{ applicantId: string; status: ApplicantEmailStatus } | null>(null);
  const [screeningDialogOpen, setScreeningDialogOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showTransferDialog, setShowTransferDialog] = useState(false);
  const [showSourceCorrectionDialog, setShowSourceCorrectionDialog] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Thin aliases so the many existing call sites below (refetch-after-write,
  // "onChanged" props, etc.) don't need to change — the actual fetching now
  // lives in the React Query hooks above.
  const fetchApplicants = refetchApplicants;
  const fetchJobs = () => queryClient.invalidateQueries({ queryKey: queryKeys.jobPostings.all });
  const fetchProjects = () => queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
  const fetchUsers = () => invalidateUsersAndRoles(queryClient);

  const handleLogout = async () => {
    const { logAudit } = await import("@/lib/audit");
    await logAudit({ action: "LOGOUT", summary: "User logged out" });
    await supabase.auth.signOut();
    window.location.href = "/admin/login";
  };

  const updateStatus = (id: string, status: ApplicantStatus) => {
    updateApplicantStatusMutation.mutate({ id, status }, {
      onSuccess: () => {
        if (selectedApplicant?.id === id) setSelectedApplicant(prev => prev ? { ...prev, status } : null);
        toast.success(t("dash.updateStatus"));
        // إذا كانت الحالة تستدعي إيميل، افتح حوار التأكيد تلقائياً
        if ((STATUSES_WITH_EMAIL as string[]).includes(status)) {
          const a = applicants.find(x => x.id === id);
          if (a?.email) {
            setEmailDialog({ applicantId: id, status: status as ApplicantEmailStatus });
          }
        }
      },
    });
  };

  const saveNotes = (id: string) => {
    updateApplicantNotesMutation.mutate({ id, notes: editNotes }, {
      onSuccess: () => toast.success(t("dash.saveNotes")),
    });
  };

  const getFileUrl = (path: string | null) => {
    if (!path) return "";
    // Already a full URL or data URI
    if (path.startsWith("http") || path.startsWith("data:")) return path;
    // Build signed URL for private bucket paths
    return ""; // Will use async version below
  };

  const getSignedFileUrl = async (path: string): Promise<string> => {
    if (!path) return "";
    if (path.startsWith("http") || path.startsWith("data:")) return path;
    const { data } = await supabase.storage.from("resumes").createSignedUrl(path, 3600);
    return data?.signedUrl || "";
  };

  const exportExcel = async () => {
    setIsExporting(true);
    try {
      const XLSX = await import("xlsx");
      const applicantIds = filtered.map(a => a.id);
      // The in-memory list is lean; the export needs every field, fetched for
      // exactly the filtered applicants (in the same order).
      const fullApplicants = await fetchApplicantsByIds(applicantIds);
      const { data: customQuestions } = await supabase
        .from("custom_questions")
        .select("id, question_ar, question_en")
        .eq("is_active", true)
        .order("step_number", { ascending: true })
        .order("sort_order", { ascending: true });
      const customAnswers: { applicant_id: string; question_id: string; answer: string | null }[] = [];
      for (let i = 0; i < applicantIds.length; i += 200) {
        const { data } = await supabase
          .from("custom_answers")
          .select("applicant_id, question_id, answer")
          .in("applicant_id", applicantIds.slice(i, i + 200));
        if (data) customAnswers.push(...data);
      }

      const answersByApplicant = new Map<string, Map<string, string>>();
      (customAnswers || []).forEach(ans => {
        if (!answersByApplicant.has(ans.applicant_id)) answersByApplicant.set(ans.applicant_id, new Map());
        answersByApplicant.get(ans.applicant_id)!.set(ans.question_id, ans.answer || "");
      });

      const rows = fullApplicants.map(a => ({
        [t("dash.name")]: a.full_name,
        [t("field.email")]: a.email,
        [t("field.phone")]: a.phone,
        [t("field.gender")]: a.gender,
        [t("field.nationality")]: a.nationality,
        [t("field.birthDate")]: a.birth_date,
        [t("field.maritalStatus")]: a.marital_status,
        [t("field.dependents")]: a.dependents,
        [t("field.currentCity")]: a.current_city,
        [t("field.hasTransport")]: a.has_transport,
        [t("dash.position")]: a.desired_position,
        [t("field.jobType")]: a.job_type,
        [t("dash.city")]: a.preferred_city,
        [t("field.hearAbout")]: a.hear_about,
        [t("field.educationLevel")]: a.education_level,
        [t("field.major")]: a.major,
        [t("field.university")]: a.university,
        [t("field.graduationYear")]: a.graduation_year,
        [t("field.gpa")]: a.gpa,
        [t("field.currentlyStudying")]: a.currently_studying,
        [t("field.currentStudy")]: a.current_study,
        [t("field.yearsExperience")]: a.years_experience,
        [t("field.currentlyEmployed")]: a.currently_employed,
        [t("field.currentTitle")]: a.current_title,
        [t("field.currentTasks")]: a.current_tasks,
        [t("field.selfSummary")]: a.self_summary,
        [t("field.otherExperience")]: a.other_experience,
        [t("field.arabicLevel")]: a.arabic_level,
        [t("field.englishLevel")]: a.english_level,
        [t("field.otherLanguage")]: a.other_language,
        [t("field.linkedin")]: a.linkedin,
        [t("field.currentSalary")]: a.current_salary,
        [t("field.expectedSalary")]: a.expected_salary,
        [t("field.availableDate")]: a.available_date,
        [t("dash.status")]: t(`status.${a.status}`),
        [t("dash.date")]: new Date(a.created_at).toLocaleDateString(lang === "ar" ? "ar-SA" : "en-US"),
        [t("dash.notes")]: a.notes,
        [t("field.resume")]: getFileUrl(a.resume_url),
        [t("field.degreeCopy")]: getFileUrl(a.degree_url),
        [t("field.experienceCert")]: getFileUrl(a.experience_cert_url),
        [t("field.trainingCerts")]: getFileUrl(a.training_certs_url),
        [t("field.otherDocs")]: getFileUrl(a.other_docs_url),
        ...Object.fromEntries(
          (customQuestions || []).map(q => [
            (lang === "ar" ? q.question_ar : q.question_en || q.question_ar) || q.id,
            answersByApplicant.get(a.id)?.get(q.id) || "",
          ])
        ),
      }));

      const externalCompanies = Array.from(
        new Set(filtered.map(a => a.source_company?.trim()).filter((c): c is string => !!c))
      );
      const exportDate = new Date().toLocaleDateString(lang === "ar" ? "ar-SA" : "en-US");
      const signatureLines = externalCompanies.map(company =>
        lang === "ar"
          ? `جميع الحقوق محفوظة لشركة ${company} · تاريخ التصدير: ${exportDate}`
          : `All rights reserved to ${company} · Export date: ${exportDate}`
      );

      const dataStartRow = signatureLines.length ? signatureLines.length + 2 : 1;
      const ws = XLSX.utils.json_to_sheet(rows, { origin: `A${dataStartRow}` });
      if (signatureLines.length) {
        XLSX.utils.sheet_add_aoa(ws, signatureLines.map(line => [line]), { origin: "A1" });
      }
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, t("dash.applicants"));
      XLSX.writeFile(wb, `applicants_${new Date().toISOString().split("T")[0]}.xlsx`);
      toast.success(lang === "ar" ? `تم تصدير ${rows.length} متقدم` : `Exported ${rows.length} applicants`);
    } catch (err) {
      console.error(err);
      toast.error(lang === "ar" ? "حدث خطأ أثناء التصدير" : "Export failed");
    } finally {
      setIsExporting(false);
    }
  };

  // Job CRUD
  const openJobForm = (job?: JobPosting) => {
    if (job) {
      setEditingJob(job);
      setJobForm({
        title_ar: job.title_ar,
        title_en: job.title_en || "",
        description_ar: job.description_ar || "",
        description_en: job.description_en || "",
        location: job.location,
        location_en: (job as any).location_en || "",
        job_type: job.job_type,
        job_type_en: (job as any).job_type_en || "",
        department: job.department || "",
        department_en: (job as any).department_en || "",
        requirements_ar: job.requirements_ar || "",
        requirements_en: job.requirements_en || "",
        is_active: job.is_active,
        nationality_required: job.nationality_required || "",
        nationality_required_en: (job as any).nationality_required_en || "",
        vacancy_count: (job as any).vacancy_count || 1,
        experience_required_ar: (job as any).experience_required_ar || "",
        experience_required_en: (job as any).experience_required_en || "",
        degree_required_ar: (job as any).degree_required_ar || "",
        degree_required_en: (job as any).degree_required_en || "",
        additional_details_ar: (job as any).additional_details_ar || "",
        additional_details_en: (job as any).additional_details_en || "",
      });
    } else {
      setEditingJob(null);
      setJobForm({
        title_ar: "", title_en: "", description_ar: "", description_en: "",
        location: "الرياض، المملكة العربية السعودية", location_en: "Riyadh, Saudi Arabia",
        job_type: "دوام كامل", job_type_en: "Full-time",
        department: "", department_en: "", requirements_ar: "", requirements_en: "",
        is_active: true, nationality_required: "", nationality_required_en: "", vacancy_count: 1,
        experience_required_ar: "", experience_required_en: "",
        degree_required_ar: "", degree_required_en: "",
        additional_details_ar: "", additional_details_en: "",
      });
    }
    setShowJobForm(true);
  };

  const saveJob = () => {
    if (!jobForm.title_ar) { toast.error(t("validation.required")); return; }
    const payload = {
      title_ar: jobForm.title_ar,
      title_en: jobForm.title_en || null,
      description_ar: jobForm.description_ar || null,
      description_en: jobForm.description_en || null,
      location: jobForm.location,
      location_en: jobForm.location_en || null,
      job_type: jobForm.job_type,
      job_type_en: jobForm.job_type_en || null,
      department: jobForm.department || null,
      department_en: jobForm.department_en || null,
      requirements_ar: jobForm.requirements_ar || null,
      requirements_en: jobForm.requirements_en || null,
      is_active: jobForm.is_active,
      nationality_required: jobForm.nationality_required || null,
      nationality_required_en: jobForm.nationality_required_en || null,
      vacancy_count: jobForm.vacancy_count || 1,
      experience_required_ar: jobForm.experience_required_ar || null,
      experience_required_en: jobForm.experience_required_en || null,
      degree_required_ar: jobForm.degree_required_ar || null,
      degree_required_en: jobForm.degree_required_en || null,
      additional_details_ar: jobForm.additional_details_ar || null,
      additional_details_en: jobForm.additional_details_en || null,
    };

    saveJobPostingMutation.mutate({ id: editingJob?.id, payload }, {
      onSuccess: () => { toast.success(t("dash.saved")); setShowJobForm(false); },
    });
  };

  const deleteJob = (id: string) => {
    requestDelete({
      message: lang === "ar" ? "سيتم حذف هذه الوظيفة نهائياً." : "This job will be permanently deleted.",
      onConfirm: async () => {
        deleteJobPostingMutation.mutate(id, {
          onSuccess: () => toast.success(t("dash.deleted")),
          onError: (error: Error) => toast.error(error.message),
        });
      },
    });
  };

  const toggleJobActive = (id: string, active: boolean) => {
    toggleJobPostingActiveMutation.mutate({ id, active }, {
      onSuccess: () => toast.success(t("dash.saved")),
    });
  };

  const callManageUser = async (body: any) => {
    const { data: { session: s } } = await supabase.auth.getSession();
    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/manage-user`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          ...(s?.access_token ? { Authorization: `Bearer ${s.access_token}` } : {}),
        },
        body: JSON.stringify(body),
      }
    );
    return res.json();
  };

  const addUser = async () => {
    if (!newUserEmail || !newUserPassword) { toast.error(t("validation.required")); return; }
    const result = await callManageUser({
      action: "create_user",
      email: newUserEmail,
      password: newUserPassword,
      role: newUserRole,
      display_name: newUserName || newUserEmail,
    });
    if (result.error) { toast.error(result.error); return; }
    toast.success(t("dash.userAdded"));
    setShowUserForm(false);
    setNewUserEmail("");
    setNewUserPassword("");
    setNewUserName("");
    fetchUsers();
  };

  const updateUserRole = async (userId: string, role: string) => {
    const result = await callManageUser({ action: "update_role", user_id: userId, role });
    if (result.error) { toast.error(result.error); return; }
    toast.success(t("dash.roleUpdated"));
    fetchUsers();
  };

  const toggleUserActive = async (userId: string, isActive: boolean) => {
    const result = await callManageUser({ action: "toggle_active", user_id: userId, is_active: isActive });
    if (result.error) { toast.error(result.error); return; }
    toast.success(t("dash.statusUpdated"));
    fetchUsers();
  };

  const resetUserPassword = async (userId: string, newPassword: string) => {
    const result = await callManageUser({ action: "reset_password", user_id: userId, new_password: newPassword });
    if (result.error) return { error: result.error };
    toast.success(t("dash.passwordReset"));
    return {};
  };

  const deleteUser = (userId: string) => {
    requestDelete({
      message: lang === "ar" ? "سيتم حذف هذا المستخدم نهائياً." : "This user will be permanently deleted.",
      onConfirm: async () => {
        const result = await callManageUser({ action: "delete_user", user_id: userId });
        if (result.error) { toast.error(result.error); return; }
        toast.success(t("dash.userDeleted"));
        fetchUsers();
      },
    });
  };

  // Project management
  const saveProject = () => {
    if (!projectForm.name_ar) { toast.error(t("validation.required")); return; }
    const payload = {
      name_ar: projectForm.name_ar,
      name_en: projectForm.name_en || null,
      description_ar: projectForm.description_ar || null,
      description_en: projectForm.description_en || null,
      logo_url: projectForm.logo_url || null,
      logo_height: projectForm.logo_height,
      logo_width: projectForm.logo_width,
      logo_fit: projectForm.logo_fit,
      logo_radius: projectForm.logo_radius,
      logo_rotation: projectForm.logo_rotation,
      logo_padding: projectForm.logo_padding,
      logo_bg_color: projectForm.logo_bg_color || null,
      logo_shadow: projectForm.logo_shadow,
      logo_border: projectForm.logo_border,
    };

    saveProjectMutation.mutate({ id: editingProjectId, payload }, {
      onSuccess: () => {
        toast.success(t("dash.saved"));
        setShowProjectForm(false);
        setEditingProjectId(null);
        setProjectForm(emptyProjectForm);
      },
      onError: (error: Error) => toast.error(error.message),
    });
  };

  const activeApplicants = useMemo(() => applicants.filter(a => !a.is_archived), [applicants]);
  const archivedApplicants = useMemo(() => applicants.filter(a => a.is_archived), [applicants]);

  // Export / advanced-filter / duplicate-scan all need the *complete* dataset to be correct —
  // lock them out while a background fetch is still streaming in the rest of the rows.
  const dataStreaming = applicantsLoading || (applicantsLoadProgress.total > 0 && applicantsLoadProgress.loaded < applicantsLoadProgress.total);
  // While the list is still streaming in, the stat cards use exact counts
  // from the database instead of the partial in-memory list.
  const { data: serverStats } = useApplicantStatsQuery(dataStreaming);
  const notifyStillLoading = () => toast.info(lang === "ar"
    ? "انتظر اكتمال تحميل كل بيانات المتقدمين لاستخدام هذه الميزة"
    : "Wait for all applicants data to finish loading to use this feature");

  const searchStatusFiltered: ApplicantListItem[] = useMemo(() => activeApplicants.filter(a => {
    const matchSearch = a.full_name.toLowerCase().includes(searchTermDebounced.toLowerCase()) ||
      (a.desired_position || "").toLowerCase().includes(searchTermDebounced.toLowerCase());
    const matchStatus = filterStatus === "all" || a.status === filterStatus;
    return matchSearch && matchStatus;
  }), [activeApplicants, searchTermDebounced, filterStatus]);

  const filtered: ApplicantListItem[] = useMemo(() => applyAdvancedFilters(
    searchStatusFiltered,
    advFilters,
    aiSelectedIds,
  ), [searchStatusFiltered, advFilters, aiSelectedIds]);

  const filteredArchived = useMemo(() => archivedApplicants.filter(a => {
    const matchSearch = a.full_name.toLowerCase().includes(searchTermDebounced.toLowerCase()) ||
      (a.desired_position || "").toLowerCase().includes(searchTermDebounced.toLowerCase());
    return matchSearch;
  }), [archivedApplicants, searchTermDebounced]);

  // Only the current page is ever mounted in the DOM — keeps the table fast no matter how many rows match.
  const APPLICANTS_PAGE_SIZE = 50;
  const pagedFiltered = useMemo(
    () => filtered.slice((applicantsPage - 1) * APPLICANTS_PAGE_SIZE, applicantsPage * APPLICANTS_PAGE_SIZE),
    [filtered, applicantsPage]
  );
  const pagedFilteredArchived = useMemo(
    () => filteredArchived.slice((archivePage - 1) * APPLICANTS_PAGE_SIZE, archivePage * APPLICANTS_PAGE_SIZE),
    [filteredArchived, archivePage]
  );

  // Archiving/restoring a row can shrink the list below the current page without touching the filters above.
  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(filtered.length / APPLICANTS_PAGE_SIZE));
    if (applicantsPage > maxPage) setApplicantsPage(maxPage);
  }, [filtered.length, applicantsPage]);
  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(filteredArchived.length / APPLICANTS_PAGE_SIZE));
    if (archivePage > maxPage) setArchivePage(maxPage);
  }, [filteredArchived.length, archivePage]);

  const archiveApplicant = (id: string) => {
    if (!confirm(lang === "ar" ? "هل تريد أرشفة هذا المتقدم؟" : "Archive this applicant?")) return;
    archiveApplicantMutation.mutate(id, {
      onSuccess: () => {
        setSelectedApplicant(null);
        toast.success(lang === "ar" ? "تم الأرشفة بنجاح" : "Archived successfully");
      },
    });
  };

  const restoreApplicant = (id: string) => {
    restoreApplicantMutation.mutate(id, {
      onSuccess: () => toast.success(lang === "ar" ? "تمت الاستعادة بنجاح" : "Restored successfully"),
    });
  };

  // Chart data — recomputed only when the underlying applicants actually change, not on every render.
  const statusData = useMemo(() => STATUSES.map((s, i) => ({
    name: t(`status.${s}`), value: activeApplicants.filter(a => a.status === s).length, fill: CHART_COLORS[i],
  })).filter(d => d.value > 0), [activeApplicants, lang]);

  const positionData = useMemo(() => Object.entries(
    activeApplicants.reduce((acc, a) => { const pos = a.desired_position || "N/A"; acc[pos] = (acc[pos] || 0) + 1; return acc; }, {} as Record<string, number>)
  ).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, value]) => ({ name: name.substring(0, 20), value })), [activeApplicants]);

  const monthlyData = useMemo(() => {
    const months: Record<string, number> = {};
    activeApplicants.forEach(a => { const m = new Date(a.created_at).toLocaleDateString(lang === "ar" ? "ar-SA" : "en-US", { month: "short", year: "numeric" }); months[m] = (months[m] || 0) + 1; });
    return Object.entries(months).map(([name, value]) => ({ name, value })).reverse().slice(0, 12).reverse();
  }, [activeApplicants, lang]);

  const stats = useMemo(() => [
    { label: t("dash.totalApplicants"), value: dataStreaming && serverStats ? serverStats.total : activeApplicants.length, icon: Users, color: "text-blue-500", bg: "bg-blue-500/10" },
    { label: t("dash.newApplicants"), value: dataStreaming && serverStats ? serverStats.new : activeApplicants.filter(a => a.status === "new").length, icon: UserPlus, color: "text-yellow-500", bg: "bg-yellow-500/10" },
    { label: t("dash.inInterview"), value: dataStreaming && serverStats ? serverStats.interview : activeApplicants.filter(a => ["phone_interview", "in_person_interview"].includes(a.status)).length, icon: Phone, color: "text-purple-500", bg: "bg-purple-500/10" },
    { label: t("dash.hired"), value: dataStreaming && serverStats ? serverStats.hired : activeApplicants.filter(a => a.status === "hired").length, icon: CheckCircle2, color: "text-green-500", bg: "bg-green-500/10" },
  ], [activeApplicants, lang, dataStreaming, serverStats]);

  // Search filters for Jobs / Users / Projects tabs
  const filteredJobs = jobs.filter(job => {
    const q = jobsSearch.trim().toLowerCase();
    if (!q) return true;
    return [job.title_ar, (job as any).title_en, job.location, (job as any).location_en]
      .some(v => (v || "").toLowerCase().includes(q));
  });

  const filteredUsers = users.filter((user: any) => {
    const q = usersSearch.trim().toLowerCase();
    if (!q) return true;
    return [user.display_name, user.email].some((v: string) => (v || "").toLowerCase().includes(q));
  });

  const filteredProjects = projects.filter((p: any) => {
    const q = projectsSearch.trim().toLowerCase();
    if (!q) return true;
    return [p.name_ar, p.name_en].some((v: string) => (v || "").toLowerCase().includes(q));
  });

  const isAdmin = currentUserRole === "admin";

  // Build the sidebar navigation, grouped and gated by permissions
  const tabAllowed = (key: string) => isAdmin || hasPermission(key as any);
  const navGroups: DashboardNavGroup[] = [];

  const applicantsItems: DashboardNavGroup["items"] = [];
  if (tabAllowed("tab.applicants")) {
    applicantsItems.push({ value: "applicants", label: t("dash.tab.applicants"), icon: Users });
    applicantsItems.push({ value: "archive", label: lang === "ar" ? "الأرشيف" : "Archive", icon: Archive, badge: archivedApplicants.length || undefined });
  }
  if (applicantsItems.length) navGroups.push({ id: "applicants", title: lang === "ar" ? "المتقدمون" : "Applicants", items: applicantsItems });

  const recruitmentItems: DashboardNavGroup["items"] = [];
  if (tabAllowed("tab.jobs")) recruitmentItems.push({ value: "jobs", label: t("dash.tab.jobs"), icon: Briefcase });
  if (tabAllowed("tab.job_ads")) recruitmentItems.push({ value: "job_ads", label: lang === "ar" ? "إعلانات الوظائف" : "Job Ads", icon: Sparkles });
  if (tabAllowed("tab.recruitment")) recruitmentItems.push({ value: "recruitment", label: lang === "ar" ? "إدارة التوظيف" : "Recruitment", icon: Target });
  if (tabAllowed("tab.rejection_reasons")) recruitmentItems.push({ value: "rejection_reasons", label: lang === "ar" ? "أسباب الرفض" : "Rejection Reasons", icon: Mail });
  if (tabAllowed("tab.jobpage")) recruitmentItems.push({ value: "jobpage", label: lang === "ar" ? "صفحة الوظائف" : "Job Page", icon: Globe });
  if (isAdmin) recruitmentItems.push({ value: "interviews", label: lang === "ar" ? "جدولة المقابلات" : "Interviews", icon: CalendarDays });
  if (isAdmin) recruitmentItems.push({ value: "scorecards", label: lang === "ar" ? "تقييمات المقابلة" : "Scorecards", icon: Star });
  if (isAdmin) recruitmentItems.push({ value: "offer_letters", label: lang === "ar" ? "عروض التوظيف" : "Offer Letters", icon: FileCheck });
  if (isAdmin) recruitmentItems.push({ value: "talent_pool", label: lang === "ar" ? "مجمع المواهب" : "Talent Pool", icon: Users2 });
  if (isAdmin) recruitmentItems.push({ value: "referrals", label: lang === "ar" ? "برنامج الإحالة" : "Referrals", icon: UserPlus2 });
  if (isAdmin) recruitmentItems.push({ value: "assessments", label: lang === "ar" ? "اختبارات المرشحين" : "Assessments", icon: FileQuestion });
  if (isAdmin) recruitmentItems.push({ value: "messaging", label: lang === "ar" ? "الرسائل النصية والواتساب" : "SMS & WhatsApp", icon: MessageSquare });
  if (isAdmin) recruitmentItems.push({ value: "video_interviews", label: lang === "ar" ? "مقابلات الفيديو" : "Video Interviews", icon: Video });
  if (isAdmin) recruitmentItems.push({ value: "job_boards", label: lang === "ar" ? "النشر على مواقع التوظيف" : "Job Board Publishing", icon: Share2 });
  if (isAdmin) recruitmentItems.push({ value: "talent_exchange", label: lang === "ar" ? "سوق إعادة التوظيف" : "Redeployment Exchange", icon: Users2 });
  if (recruitmentItems.length) navGroups.push({ id: "recruitment", title: lang === "ar" ? "التوظيف" : "Recruitment", items: recruitmentItems });

  const managementItems: DashboardNavGroup["items"] = [];
  if (isAdmin || hasPermission("hr_forms.access" as any)) managementItems.push({ value: "hr_forms", label: lang === "ar" ? "نماذج الموارد البشرية" : "HR Forms", icon: ClipboardList });
  if (tabAllowed("tab.projects")) managementItems.push({ value: "projects", label: t("dash.tab.projects"), icon: FolderOpen });
  if (tabAllowed("tab.users")) managementItems.push({ value: "users", label: t("dash.tab.users"), icon: UserCog });
  if (tabAllowed("tab.analytics")) managementItems.push({ value: "analytics", label: t("dash.tab.analytics"), icon: BarChart3 });
  if (isAdmin) managementItems.push({ value: "job_requisitions", label: lang === "ar" ? "طلبات شغل الوظائف" : "Job Requisitions", icon: ClipboardList });
  if (isAdmin) managementItems.push({ value: "sla_dashboard", label: lang === "ar" ? "لوحة SLA" : "SLA Dashboard", icon: Timer });
  if (isAdmin) managementItems.push({ value: "recruiter_assignment", label: lang === "ar" ? "تعيين المجندين" : "Recruiter Assignment", icon: UserCog2 });
  if (isAdmin) managementItems.push({ value: "onboarding", label: lang === "ar" ? "التأهيل الوظيفي" : "Onboarding", icon: GraduationCap });
  if (isAdmin) managementItems.push({ value: "budget_tracking", label: lang === "ar" ? "الميزانية والتكلفة" : "Budget Tracking", icon: DollarSign });
  if (isAdmin) managementItems.push({ value: "automation_rules", label: lang === "ar" ? "أتمتة المسار" : "Automation Rules", icon: Zap });
  if (isAdmin) managementItems.push({ value: "client_rental", label: lang === "ar" ? "الشركات المستأجرة" : "Client Rental", icon: Building2 });
  if (isAdmin) managementItems.push({ value: "email_templates", label: lang === "ar" ? "قوالب البريد والحملات" : "Email Templates", icon: MailPlus });
  if (managementItems.length) navGroups.push({ id: "management", title: lang === "ar" ? "الإدارة" : "Management", items: managementItems });

  const aiItems: DashboardNavGroup["items"] = [];
  if (tabAllowed("tab.ai_doctor")) aiItems.push({ value: "ai_doctor", label: lang === "ar" ? "طبيب النظام" : "AI Doctor", icon: Stethoscope });
  if (tabAllowed("tab.ai_usage")) aiItems.push({ value: "ai_usage", label: lang === "ar" ? "استهلاك الذكاء" : "AI Usage", icon: Activity });
  if (tabAllowed("tab.ai_settings")) aiItems.push({ value: "ai_settings", label: lang === "ar" ? "إعدادات الذكاء" : "AI Settings", icon: Bot });
  if (aiItems.length) navGroups.push({ id: "ai", title: lang === "ar" ? "الذكاء الاصطناعي" : "AI Tools", items: aiItems });

  const systemItems: DashboardNavGroup["items"] = [];
  if (tabAllowed("tab.settings")) systemItems.push({ value: "settings", label: t("dash.tab.settings"), icon: Settings });
  if (tabAllowed("tab.backup")) systemItems.push({ value: "backup", label: lang === "ar" ? "نسخ احتياطي" : "Backup", icon: Database });
  if (tabAllowed("tab.auditlog")) systemItems.push({ value: "auditlog", label: lang === "ar" ? "سجل النظام" : "System Log", icon: Shield });
  if (isAdmin) systemItems.push({ value: "system_health", label: lang === "ar" ? "صحة النظام" : "System Health", icon: Activity });
  if (isAdmin) systemItems.push({ value: "system_tests", label: lang === "ar" ? "اختبارات النظام" : "System Tests", icon: FlaskConical });
  if (isAdmin) systemItems.push({ value: "security_scanner", label: lang === "ar" ? "فاحص الأمان" : "Security Scanner", icon: ShieldCheck });
  if (isAdmin) systemItems.push({ value: "gdpr_tools", label: lang === "ar" ? "الخصوصية والامتثال" : "Privacy & Compliance", icon: ShieldCheck });
  if (isAdmin) systemItems.push({ value: "integrations", label: lang === "ar" ? "التكاملات والـ Webhooks" : "Integrations", icon: Plug });
  if (tabAllowed("tab.trash")) systemItems.push({ value: "trash", label: lang === "ar" ? "سلة المحذوفات" : "Trash", icon: Trash2 });
  if (systemItems.length) navGroups.push({ id: "system", title: lang === "ar" ? "النظام" : "System", items: systemItems });

  const flatNavItems = navGroups.flatMap((g) => g.items);
  const showSidebar = navStyle !== "classic";
  const sidebarProps = {
    groups: navGroups,
    activeTab,
    // "hr_forms" is a standalone route (its own sub-app), not a dashboard tab.
    onChange: (v: string) => (v === "hr_forms" ? navigate("/admin/hr-forms") : setActiveTab(v)),
    collapsed: sidebarCollapsed,
    onToggleCollapsed: () => setSidebarCollapsed((v) => !v),
    mobileOpen: mobileNavOpen,
    onCloseMobile: () => setMobileNavOpen(false),
    dir,
    title: t("dash.title"),
    collapseLabel: lang === "ar" ? "طي القائمة" : "Collapse",
    expandLabel: lang === "ar" ? "توسيع القائمة" : "Expand",
  };

  return (
    <div className="min-h-screen bg-background relative flex" dir={dir}>
      <AuroraBackground />
      {navStyle === "modern" && <DashboardSidebar {...sidebarProps} />}
      {navStyle === "futuristic" && <DashboardSidebarFuturistic {...sidebarProps} />}
      <div className="flex-1 min-w-0 flex flex-col">
      {/* Header */}
      <header className="gradient-hero py-4 px-6 sticky top-0 z-30 border-b border-white/10 shadow-elevated relative overflow-hidden">
        <AINetworkBackground className="opacity-40" />
        <div
          className="absolute inset-0 pointer-events-none opacity-60"
          style={{ background: "radial-gradient(circle at 15% 30%, hsl(var(--accent) / 0.25), transparent 55%)" }}
        />
        <div className="max-w-7xl mx-auto flex items-center justify-between relative z-10">
          <div className="flex items-center gap-3 md:gap-4">
            {showSidebar && (
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="md:hidden p-2 rounded-lg text-primary-foreground hover:bg-white/10"
                aria-label={lang === "ar" ? "فتح القائمة" : "Open menu"}
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <Link to="/"><SiteLogo heightOverride={40} /></Link>
            <div className="hidden md:flex items-center gap-2">
              <h1 className="text-primary-foreground font-bold text-lg">{t("dash.title")}</h1>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent bg-white/10 border border-white/15 rounded-full px-2.5 py-1 backdrop-blur-sm shadow-glow animate-scale-in">
                <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                AI
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <TopBar variant="light" allowCustomization />
            <NotificationsBell />
            <Link to="/jobs">
              <Button variant="ghost" className="text-primary-foreground hover:bg-white/10 gap-2">
                <Briefcase className="w-4 h-4" /><span className="hidden md:inline">{t("nav.jobs")}</span>
              </Button>
            </Link>
            <Button variant="ghost" onClick={handleLogout} className="text-primary-foreground hover:bg-white/10 gap-2">
              <LogOut className="w-4 h-4" /><span className="hidden md:inline">{t("dash.logout")}</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full p-4 md:p-6 space-y-6 content-fade-in">
        {/* Stats — only on the Applicants tab; Recruitment & Analytics have their own dedicated KPI sections */}
        {activeTab === "applicants" && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {applicantsLoading && applicants.length === 0 ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <Card key={i} className="overflow-hidden">
                    <CardContent className="p-4 md:p-6">
                      <div className="flex items-center justify-between">
                        <div className="space-y-2">
                          <Skeleton className="h-3 w-20" />
                          <Skeleton className="h-7 w-12" />
                        </div>
                        <Skeleton className="w-12 h-12 md:w-14 md:h-14 rounded-2xl" />
                      </div>
                    </CardContent>
                  </Card>
                ))
              ) : stats.map((stat, i) => (
                <Card key={i} className="group overflow-hidden hover:shadow-elevated hover:-translate-y-0.5">
                  <CardContent className="p-4 md:p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-muted-foreground text-xs md:text-sm font-medium">{stat.label}</p>
                        <p className="text-2xl md:text-3xl font-bold mt-1 tracking-tight">{stat.value}</p>
                      </div>
                      <div className={`w-12 h-12 md:w-14 md:h-14 rounded-2xl ${stat.bg} flex items-center justify-center transition-transform duration-300 group-hover:scale-110`}>
                        <stat.icon className={`w-6 h-6 md:w-7 md:h-7 ${stat.color}`} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {applicantsLoadProgress.total > 0 && applicantsLoadProgress.loaded < applicantsLoadProgress.total && (
              <div className="flex items-center gap-3 p-3 rounded-lg border bg-muted/30">
                <CircularProgress percent={(applicantsLoadProgress.loaded / applicantsLoadProgress.total) * 100} />
                <div className="text-sm">
                  <p className="font-medium">{lang === "ar" ? "جاري تحميل بقية بيانات المتقدمين في الخلفية..." : "Loading the rest of the applicants in the background..."}</p>
                  <p className="text-muted-foreground text-xs">
                    {lang === "ar"
                      ? `تم تحميل ${applicantsLoadProgress.loaded.toLocaleString()} من إجمالي ${applicantsLoadProgress.total.toLocaleString()} — الأرقام أعلاه والجدول يتحدثان تلقائياً`
                      : `Loaded ${applicantsLoadProgress.loaded.toLocaleString()} of ${applicantsLoadProgress.total.toLocaleString()} — the stats and table above update automatically`}
                  </p>
                </div>
              </div>
            )}
          </>
        )}

        {/* Tabs */}
        <Suspense fallback={<div className="flex items-center justify-center py-16"><div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" /></div>}>
        <Tabs value={activeTab} onValueChange={(v) => (v === "hr_forms" ? navigate("/admin/hr-forms") : setActiveTab(v))}>
          {navStyle === "classic" && (
            <TabsList className="flex flex-wrap w-full h-auto gap-1.5 p-1.5 bg-muted/60 backdrop-blur-sm border border-border/50 rounded-xl justify-start shadow-sm">
              {flatNavItems.map((item) => (
                <TabsTrigger
                  key={item.value}
                  value={item.value}
                  className="h-9 px-4 text-sm font-medium rounded-lg flex items-center gap-1.5 transition-all duration-300 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-md hover:text-foreground"
                >
                  <item.icon className="w-3.5 h-3.5" />
                  {item.label}
                  {!!item.badge && <Badge variant="secondary" className="text-[10px] px-1 py-0 h-4 ms-1">{item.badge}</Badge>}
                </TabsTrigger>
              ))}
            </TabsList>
          )}
          {/* APPLICANTS TAB */}
          <TabsContent value="applicants">
            {isAdmin && (
              <div className="mb-3 space-y-2">
                <ApplicantsImport onChanged={fetchApplicants} onImportComplete={() => setDupCleanupOpen(true)} />
                <ApplicantsMappedImport onChanged={fetchApplicants} onImportComplete={() => setDupCleanupOpen(true)} />
                <ApplicantsDuplicateCleanup applicants={applicants} onChanged={fetchApplicants} open={dupCleanupOpen} onOpenChange={setDupCleanupOpen} locked={dataStreaming} />
              </div>
            )}
            <ApplicantsAdvancedFilters
              applicants={filtered}
              baseApplicants={searchStatusFiltered}
              lang={lang}
              filters={advFilters}
              setFilters={setAdvFilters}
              aiSelectedIds={aiSelectedIds}
              setAiSelectedIds={setAiSelectedIds}
              aiSummary={aiSummary}
              setAiSummary={setAiSummary}
              locked={dataStreaming}
              isAdmin={isAdmin}
            />
            <Card>
              <CardHeader className="pb-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <CardTitle className="flex items-center gap-2"><Users className="w-5 h-5" />{t("dash.applicants")}</CardTitle>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative">
                      <Search className="absolute top-2.5 w-4 h-4 text-muted-foreground" style={{ [dir === "rtl" ? "right" : "left"]: "0.75rem" }} />
                      <Input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder={t("dash.search")} className="w-full sm:w-64" style={{ [dir === "rtl" ? "paddingRight" : "paddingLeft"]: "2.5rem" }} />
                    </div>
                    <Select value={filterStatus} onValueChange={setFilterStatus}>
                      <SelectTrigger className="w-full sm:w-44"><SelectValue placeholder={t("dash.filterStatus")} /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t("dash.all")}</SelectItem>
                        {STATUSES.map(s => <SelectItem key={s} value={s}>{t(`status.${s}`)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Button
                      onClick={() => { if (dataStreaming) { notifyStillLoading(); return; } exportExcel(); }}
                      variant="outline"
                      disabled={isExporting}
                      className={`gap-2 ${dataStreaming ? "opacity-50" : ""}`}
                    >
                      <Download className="w-4 h-4" />{t("dash.export")}
                    </Button>
                    {selectedIds.size > 0 && (
                      <Button onClick={() => setShowTransferDialog(true)} className="gap-2 gradient-accent text-accent-foreground">
                        <Briefcase className="w-4 h-4" />{lang === "ar" ? `نقل (${selectedIds.size}) إلى التوظيف` : `Transfer (${selectedIds.size}) to Recruitment`}
                      </Button>
                    )}
                    {selectedIds.size > 0 && (
                      <Button onClick={() => setShowSourceCorrectionDialog(true)} variant="outline" className="gap-2">
                        <Tag className="w-4 h-4" />{lang === "ar" ? `تصحيح مصدر (${selectedIds.size})` : `Correct source (${selectedIds.size})`}
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">
                          <Checkbox
                            checked={filtered.length > 0 && filtered.every(a => selectedIds.has(a.id))}
                            onCheckedChange={(v) => {
                              const s = new Set(selectedIds);
                              if (v) filtered.forEach(a => s.add(a.id));
                              else filtered.forEach(a => s.delete(a.id));
                              setSelectedIds(s);
                            }}
                          />
                        </TableHead>
                        <TableHead>{t("dash.name")}</TableHead>
                        <TableHead>{t("dash.position")}</TableHead>
                        <TableHead>{t("dash.city")}</TableHead>
                        <TableHead>{t("dash.status")}</TableHead>
                        <TableHead>{t("dash.date")}</TableHead>
                        <TableHead>{t("dash.actions")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {applicantsLoading && applicants.length === 0 ? (
                        Array.from({ length: 8 }).map((_, i) => (
                          <TableRow key={i}>
                            <TableCell><Skeleton className="h-4 w-4" /></TableCell>
                            <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                            <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                            <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                            <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
                            <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                            <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                          </TableRow>
                        ))
                      ) : filtered.length === 0 ? (
                        <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">{t("dash.search")}</TableCell></TableRow>
                      ) : pagedFiltered.map(a => (
                        <TableRow key={a.id} className="cursor-pointer hover:bg-muted/50" onClick={() => { setSelectedApplicant(a); setEditNotes(a.notes || ""); }}>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selectedIds.has(a.id)}
                              onCheckedChange={(v) => {
                                const s = new Set(selectedIds);
                                if (v) s.add(a.id); else s.delete(a.id);
                                setSelectedIds(s);
                              }}
                            />
                          </TableCell>
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span>{a.full_name}</span>
                              {a.source === "external" && (
                                <Badge variant="outline" className="text-[10px] border-amber-500 text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30" title={a.source_company || ""}>
                                  📦 خارجي{a.source_company ? ` · ${a.source_company}` : ""}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>{a.desired_position}</TableCell>
                          <TableCell>{a.preferred_city}</TableCell>
                          <TableCell><Badge className={`${STATUS_COLORS[a.status]} border-0`}>{t(`status.${a.status}`)}</Badge></TableCell>
                          <TableCell className="text-sm text-muted-foreground">{new Date(a.created_at).toLocaleDateString(lang === "ar" ? "ar-SA" : "en-US")}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setSelectedApplicant(a); setEditNotes(a.notes || ""); }}><Eye className="w-4 h-4" /></Button>
                              <Button size="sm" variant="ghost" className="text-destructive" onClick={(e) => { e.stopPropagation(); archiveApplicant(a.id); }}><Archive className="w-4 h-4" /></Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {filtered.length > APPLICANTS_PAGE_SIZE && (
                  <div className="flex items-center justify-between gap-3 mt-3 text-sm">
                    <span className="text-muted-foreground">
                      {lang === "ar"
                        ? `عرض ${(applicantsPage - 1) * APPLICANTS_PAGE_SIZE + 1}-${Math.min(applicantsPage * APPLICANTS_PAGE_SIZE, filtered.length)} من ${filtered.length}`
                        : `Showing ${(applicantsPage - 1) * APPLICANTS_PAGE_SIZE + 1}-${Math.min(applicantsPage * APPLICANTS_PAGE_SIZE, filtered.length)} of ${filtered.length}`}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" disabled={applicantsPage <= 1} onClick={() => setApplicantsPage(p => p - 1)}>{lang === "ar" ? "السابق" : "Previous"}</Button>
                      <span className="text-muted-foreground">{applicantsPage} / {Math.ceil(filtered.length / APPLICANTS_PAGE_SIZE)}</span>
                      <Button size="sm" variant="outline" disabled={applicantsPage >= Math.ceil(filtered.length / APPLICANTS_PAGE_SIZE)} onClick={() => setApplicantsPage(p => p + 1)}>{lang === "ar" ? "التالي" : "Next"}</Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ARCHIVE TAB */}
          <TabsContent value="archive">
            <Card>
              <CardHeader className="pb-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <CardTitle className="flex items-center gap-2"><Archive className="w-5 h-5" />{lang === "ar" ? "الأرشيف" : "Archive"} ({archivedApplicants.length})</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                {filteredArchived.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Archive className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p>{lang === "ar" ? "لا توجد سجلات مؤرشفة" : "No archived records"}</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("dash.name")}</TableHead>
                          <TableHead>{t("dash.position")}</TableHead>
                          <TableHead>{t("dash.status")}</TableHead>
                          <TableHead>{lang === "ar" ? "تاريخ الأرشفة" : "Archived At"}</TableHead>
                          <TableHead>{t("dash.actions")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pagedFilteredArchived.map(a => (
                          <TableRow key={a.id}>
                            <TableCell className="font-medium">{a.full_name}</TableCell>
                            <TableCell>{a.desired_position}</TableCell>
                            <TableCell><Badge className={`${STATUS_COLORS[a.status]} border-0`}>{t(`status.${a.status}`)}</Badge></TableCell>
                            <TableCell className="text-sm text-muted-foreground">{a.archived_at ? new Date(a.archived_at).toLocaleDateString(lang === "ar" ? "ar-SA" : "en-US") : "-"}</TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1">
                                <Button size="sm" variant="ghost" onClick={() => { setSelectedApplicant(a); setEditNotes(a.notes || ""); }}><Eye className="w-4 h-4" /></Button>
                                <Button size="sm" variant="outline" className="gap-1 text-primary" onClick={() => restoreApplicant(a.id)}><RotateCcw className="w-4 h-4" />{lang === "ar" ? "استعادة" : "Restore"}</Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
                {filteredArchived.length > APPLICANTS_PAGE_SIZE && (
                  <div className="flex items-center justify-between gap-3 mt-3 text-sm">
                    <span className="text-muted-foreground">
                      {lang === "ar"
                        ? `عرض ${(archivePage - 1) * APPLICANTS_PAGE_SIZE + 1}-${Math.min(archivePage * APPLICANTS_PAGE_SIZE, filteredArchived.length)} من ${filteredArchived.length}`
                        : `Showing ${(archivePage - 1) * APPLICANTS_PAGE_SIZE + 1}-${Math.min(archivePage * APPLICANTS_PAGE_SIZE, filteredArchived.length)} of ${filteredArchived.length}`}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" disabled={archivePage <= 1} onClick={() => setArchivePage(p => p - 1)}>{lang === "ar" ? "السابق" : "Previous"}</Button>
                      <span className="text-muted-foreground">{archivePage} / {Math.ceil(filteredArchived.length / APPLICANTS_PAGE_SIZE)}</span>
                      <Button size="sm" variant="outline" disabled={archivePage >= Math.ceil(filteredArchived.length / APPLICANTS_PAGE_SIZE)} onClick={() => setArchivePage(p => p + 1)}>{lang === "ar" ? "التالي" : "Next"}</Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="jobs">
            <Card>
              <CardHeader>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <CardTitle className="flex items-center gap-2"><Briefcase className="w-5 h-5" />{t("dash.manageJobs")}</CardTitle>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative">
                      <Search className="absolute top-2.5 w-4 h-4 text-muted-foreground" style={{ [dir === "rtl" ? "right" : "left"]: "0.75rem" }} />
                      <Input value={jobsSearch} onChange={e => setJobsSearch(e.target.value)} placeholder={t("dash.search")} className="w-full sm:w-64" style={{ [dir === "rtl" ? "paddingRight" : "paddingLeft"]: "2.5rem" }} />
                    </div>
                    <Button onClick={() => openJobForm()} className="gradient-accent text-accent-foreground gap-2"><Plus className="w-4 h-4" />{t("dash.addJob")}</Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <JobsExcelTools jobs={jobs} onChanged={fetchJobs} />
                {filteredJobs.length === 0 ? (
                  <p className="text-muted-foreground text-sm text-center py-8">{lang === "ar" ? "لا توجد وظائف مطابقة" : "No matching jobs"}</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("dash.jobTitle")}</TableHead>
                          <TableHead>{t("dash.jobLocation")}</TableHead>
                          <TableHead>{t("dash.jobType")}</TableHead>
                          <TableHead>{t("dash.status")}</TableHead>
                          <TableHead>{t("dash.actions")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredJobs.map(job => (
                          <TableRow key={job.id}>
                            <TableCell className="font-medium">{lang === "ar" ? job.title_ar : (job.title_en || job.title_ar)}</TableCell>
                            <TableCell>{lang === "ar" ? job.location : ((job as any).location_en || job.location)}</TableCell>
                            <TableCell>{lang === "ar" ? job.job_type : ((job as any).job_type_en || job.job_type)}</TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <Switch checked={job.is_active} onCheckedChange={(v) => toggleJobActive(job.id, v)} />
                                <span className="text-xs">{job.is_active ? t("dash.jobActive") : t("dash.jobInactive")}</span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1">
                                <Button size="sm" variant="ghost" onClick={() => openJobForm(job)}><Pencil className="w-4 h-4" /></Button>
                                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => deleteJob(job.id)}><Trash2 className="w-4 h-4" /></Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="users">
            <Card>
              <CardHeader>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <CardTitle className="flex items-center gap-2"><Users className="w-5 h-5" />{t("dash.manageUsers")}</CardTitle>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative">
                      <Search className="absolute top-2.5 w-4 h-4 text-muted-foreground" style={{ [dir === "rtl" ? "right" : "left"]: "0.75rem" }} />
                      <Input value={usersSearch} onChange={e => setUsersSearch(e.target.value)} placeholder={t("dash.search")} className="w-full sm:w-64" style={{ [dir === "rtl" ? "paddingRight" : "paddingLeft"]: "2.5rem" }} />
                    </div>
                    <Button onClick={() => setShowUserForm(true)} className="gradient-accent text-accent-foreground gap-2"><Plus className="w-4 h-4" />{t("dash.addUser")}</Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {filteredUsers.length === 0 ? (
                  <p className="text-muted-foreground text-sm text-center py-8">{users.length === 0 ? t("dash.noUsers") : (lang === "ar" ? "لا يوجد مستخدمون مطابقون" : "No matching users")}</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("dash.userName")}</TableHead>
                          <TableHead>{t("dash.userEmail")}</TableHead>
                          <TableHead>{t("dash.userRole")}</TableHead>
                          <TableHead>{t("dash.userStatus")}</TableHead>
                          <TableHead>{t("dash.actions")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredUsers.map((user: any) => {
                          const userRole = userRoles.find((r: any) => r.user_id === user.user_id);
                          const isCurrentUser = false; // handled by AdminGuard
                          return (
                            <TableRow key={user.id}>
                              <TableCell className="font-medium">{user.display_name || user.email}</TableCell>
                              <TableCell dir="ltr" className="text-sm">{user.email}</TableCell>
                              <TableCell>
                                <Select
                                  value={userRole?.role || ""}
                                  onValueChange={(v) => updateUserRole(user.user_id, v)}
                                  disabled={isCurrentUser}
                                >
                                  <SelectTrigger className="w-40"><SelectValue placeholder="-" /></SelectTrigger>
                                  <SelectContent>
                                    {ROLES.map(r => <SelectItem key={r} value={r}>{t(`role.${r}`)}</SelectItem>)}
                                  </SelectContent>
                                </Select>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <Switch
                                    checked={user.is_active !== false}
                                    onCheckedChange={(v) => toggleUserActive(user.user_id, v)}
                                    disabled={isCurrentUser}
                                  />
                                  <span className="text-xs">
                                    {user.is_active !== false ? t("dash.userActive") : t("dash.userInactive")}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  {!isCurrentUser && (
                                    <>
                                      <Button size="sm" variant="ghost" onClick={() => setPermDialogUser({ id: user.user_id, name: user.display_name || user.email, role: userRole?.role || "" })}>
                                        <Shield className="w-4 h-4" />
                                      </Button>
                                      <Button size="sm" variant="ghost" title={t("dash.resetPassword")} onClick={() => setResetPasswordUser({ id: user.user_id, name: user.display_name || user.email })}>
                                        <KeyRound className="w-4 h-4" />
                                      </Button>
                                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => deleteUser(user.user_id)}>
                                        <Trash2 className="w-4 h-4" />
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* PROJECTS TAB */}
          <TabsContent value="projects">
            <Card>
              <CardHeader>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <CardTitle className="flex items-center gap-2"><FolderOpen className="w-5 h-5" />{t("dash.projects")}</CardTitle>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative">
                      <Search className="absolute top-2.5 w-4 h-4 text-muted-foreground" style={{ [dir === "rtl" ? "right" : "left"]: "0.75rem" }} />
                      <Input value={projectsSearch} onChange={e => setProjectsSearch(e.target.value)} placeholder={t("dash.search")} className="w-full sm:w-64" style={{ [dir === "rtl" ? "paddingRight" : "paddingLeft"]: "2.5rem" }} />
                    </div>
                    <Button onClick={() => { setEditingProjectId(null); setProjectForm(emptyProjectForm); setShowProjectForm(true); }} className="gradient-accent text-accent-foreground gap-2"><Plus className="w-4 h-4" />{t("dash.addProject")}</Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {filteredProjects.length === 0 ? (
                  <p className="text-muted-foreground text-sm text-center py-8">{projects.length === 0 ? (lang === "ar" ? "لا توجد مشاريع بعد" : "No projects yet") : (lang === "ar" ? "لا توجد مشاريع مطابقة" : "No matching projects")}</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                     {filteredProjects.map((p: any) => (
                      <Card key={p.id}>
                        <CardContent className="p-4">
                          <div className="flex items-center gap-3 mb-2">
                            <ProjectLogo
                              path={p.logo_url}
                              alt={p.name_ar}
                              height={Math.min(p.logo_height || 64, 56)}
                              fit={p.logo_fit}
                              radius={p.logo_radius}
                              rotation={p.logo_rotation}
                              padding={p.logo_padding}
                              bgColor={p.logo_bg_color}
                              shadow={p.logo_shadow}
                              border={p.logo_border}
                              fallbackClassName=""
                            />
                            <h3 className="font-bold">{lang === "ar" ? p.name_ar : (p.name_en || p.name_ar)}</h3>
                          </div>
                          {p.description_ar && <p className="text-muted-foreground text-sm mt-1 line-clamp-2">{lang === "ar" ? p.description_ar : (p.description_en || p.description_ar)}</p>}
                          <div className="flex items-center justify-between mt-3">
                            <Badge variant={p.is_active ? "default" : "secondary"}>{p.is_active ? t("dash.jobActive") : t("dash.jobInactive")}</Badge>
                            <div className="flex gap-1">
                              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => {
                                setEditingProjectId(p.id);
                                setProjectForm({
                                  name_ar: p.name_ar,
                                  name_en: p.name_en || "",
                                  description_ar: p.description_ar || "",
                                  description_en: p.description_en || "",
                                  logo_url: p.logo_url || "",
                                  logo_height: p.logo_height ?? 64,
                                  logo_width: p.logo_width ?? null,
                                  logo_fit: p.logo_fit ?? "contain",
                                  logo_radius: p.logo_radius ?? 12,
                                  logo_rotation: p.logo_rotation ?? 0,
                                  logo_padding: p.logo_padding ?? 0,
                                  logo_bg_color: p.logo_bg_color ?? "",
                                  logo_shadow: !!p.logo_shadow,
                                  logo_border: !!p.logo_border,
                                });
                                setShowProjectForm(true);
                              }}>
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => {
                                toggleProjectActiveMutation.mutate({ id: p.id, active: !p.is_active });
                              }}>
                                <Eye className="w-3.5 h-3.5" />
                              </Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => {
                                requestDelete({
                                  message: lang === "ar" ? "سيتم حذف هذا المشروع نهائياً." : "This project will be permanently deleted.",
                                  onConfirm: async () => {
                                    deleteProjectMutation.mutate(p.id, {
                                      onSuccess: () => toast.success(lang === "ar" ? "تم الحذف" : "Deleted"),
                                      onError: (error: Error) => toast.error(error.message),
                                    });
                                  },
                                });
                              }}>
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ANALYTICS TAB */}
          <TabsContent value="analytics" className="space-y-6">
            <AiInsightsPanel />
            <ExecutiveKPIs />
            <ReportBuilder />
            <SynonymsManager />
            <ScheduledReports />
            <AnalyticsHub applicants={activeApplicants as any} jobs={jobs as any} />
          </TabsContent>

          {/* SETTINGS TAB */}
          <TabsContent value="settings">
            <Tabs defaultValue="appearance">
              <TabsList className="flex flex-wrap h-auto gap-1.5">
                <TabsTrigger value="appearance" className="gap-1.5">
                  <Palette className="w-3.5 h-3.5" />{lang === "ar" ? "المظهر والعلامة التجارية" : "Appearance & Branding"}
                </TabsTrigger>
                <TabsTrigger value="content" className="gap-1.5">
                  <Globe className="w-3.5 h-3.5" />{lang === "ar" ? "محتوى الموقع" : "Site Content"}
                </TabsTrigger>
                <TabsTrigger value="forms" className="gap-1.5">
                  <ListChecks className="w-3.5 h-3.5" />{lang === "ar" ? "النماذج والحقول" : "Forms & Fields"}
                </TabsTrigger>
                <TabsTrigger value="security" className="gap-1.5">
                  <Shield className="w-3.5 h-3.5" />{lang === "ar" ? "الأمان" : "Security"}
                </TabsTrigger>
                <TabsTrigger value="phone_screening" className="gap-1.5">
                  <PhoneCall className="w-3.5 h-3.5" />{lang === "ar" ? "تقييم المكالمات الهاتفية" : "Phone Screening"}
                </TabsTrigger>
              </TabsList>

              <TabsContent value="appearance" className="space-y-6 mt-4">
                <Card>
                  <CardContent className="p-6">
                    <BrandingSettings />
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-6">
                    <UIStylingSettings />
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="content" className="space-y-6 mt-4">
                <Card>
                  <CardContent className="p-6">
                    <SiteContentSettings />
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="forms" className="space-y-6 mt-4">
                <Card>
                  <CardContent className="p-6">
                    <FormFieldsSettings />
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-6">
                    <CustomQuestionsSettings />
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-6">
                    <DropdownOptionsSettings />
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-6">
                    <JobCategoriesManager />
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="security" className="space-y-6 mt-4">
                <Card className="border-destructive/40">
                  <CardContent className="p-6">
                    <DeletePinSettings />
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-6">
                    <TwoFactorSettings />
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="phone_screening" className="space-y-6 mt-4">
                <Card>
                  <CardContent className="p-6">
                    <PhoneScreeningSettingsPanel />
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </TabsContent>

          {/* JOB PAGE SETTINGS TAB */}
          <TabsContent value="jobpage">
            <Card>
              <CardContent className="p-6">
                <JobPageSettings />
              </CardContent>
            </Card>
          </TabsContent>


          <TabsContent value="backup" className="space-y-6">
            <ScheduledBackups />
            <Card>
              <CardContent className="p-6">
                <BackupSettings />
              </CardContent>
            </Card>
            <ExternalBackupStatus />
          </TabsContent>

          <TabsContent value="auditlog">
            <SystemLog />
          </TabsContent>

          <TabsContent value="system_health">
            <SystemHealth />
          </TabsContent>

          <TabsContent value="security_scanner">
            <SecurityScanner />
          </TabsContent>
          <TabsContent value="system_tests">
            <SystemTests lang={lang} />
          </TabsContent>

          <TabsContent value="interviews">
            <InterviewScheduler />
          </TabsContent>

          <TabsContent value="scorecards">
            <InterviewScorecards />
          </TabsContent>

          <TabsContent value="offer_letters">
            <OfferLetters />
          </TabsContent>

          <TabsContent value="talent_pool">
            <TalentPool />
          </TabsContent>

          <TabsContent value="referrals">
            <ReferralProgram />
          </TabsContent>

          <TabsContent value="job_requisitions">
            <JobRequisitions />
          </TabsContent>

          <TabsContent value="sla_dashboard">
            <SLADashboard />
          </TabsContent>

          <TabsContent value="recruiter_assignment">
            <RecruiterAssignment />
          </TabsContent>

          <TabsContent value="onboarding">
            <OnboardingModule />
          </TabsContent>

          <TabsContent value="budget_tracking">
            <BudgetTracking />
          </TabsContent>

          <TabsContent value="automation_rules">
            <PipelineAutomation />
          </TabsContent>

          <TabsContent value="gdpr_tools">
            <GDPRTools />
          </TabsContent>

          <TabsContent value="client_rental">
            <ClientRentalManagement />
          </TabsContent>

          <TabsContent value="assessments">
            <AssessmentsModule />
          </TabsContent>

          <TabsContent value="messaging">
            <MessagingCenter />
          </TabsContent>

          <TabsContent value="video_interviews">
            <VideoInterviews />
          </TabsContent>

          <TabsContent value="job_boards">
            <JobBoardPublishing />
          </TabsContent>

          <TabsContent value="talent_exchange">
            <TalentExchangeAdminPanel />
          </TabsContent>

          <TabsContent value="email_templates">
            <EmailTemplates />
          </TabsContent>

          <TabsContent value="integrations">
            <IntegrationsHub />
          </TabsContent>

          <TabsContent value="rejection_reasons">
            <RejectionReasonsSettings />
          </TabsContent>

          <TabsContent value="job_ads">
            <JobAdvertisements />
          </TabsContent>

          <TabsContent value="trash">
            <TrashBin />
          </TabsContent>

          <TabsContent value="recruitment">
            <RecruitmentDashboard />
          </TabsContent>

          <TabsContent value="ai_doctor">
            <AiSystemDoctor />
          </TabsContent>

          <TabsContent value="ai_usage">
            <AiUsageMonitor lang={lang} />
          </TabsContent>

          <TabsContent value="ai_settings" className="space-y-4">
            <AiProviderSettings />
            <ResumeExtractionSettings />
          </TabsContent>
        </Tabs>
        </Suspense>
      </main>
      </div>

      <Suspense fallback={null}>
      {/* Applicant Detail Dialog */}
      <Dialog open={!!selectedApplicant} onOpenChange={() => setSelectedApplicant(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" dir={dir}>
          {viewApplicant && (
            <>
              <DialogHeader><DialogTitle className="text-xl">{viewApplicant.full_name}</DialogTitle></DialogHeader>
              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-sm font-medium">{t("dash.updateStatus")}</label>
                  <Select value={viewApplicant.status} onValueChange={(v) => updateStatus(viewApplicant.id, v as ApplicantStatus)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s}>{t(`status.${s}`)}</SelectItem>)}</SelectContent>
                  </Select>
                  <div className="flex flex-wrap gap-2">
                    {(STATUSES_WITH_EMAIL as string[]).includes(viewApplicant.status) && viewApplicant.email && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        onClick={() => setEmailDialog({ applicantId: viewApplicant.id, status: viewApplicant.status as ApplicantEmailStatus })}
                      >
                        <Mail className="w-4 h-4" />
                        {lang === "ar" ? "إرسال إيميل للمرشح" : "Send email to candidate"}
                      </Button>
                    )}
                    {viewApplicant.phone && (
                      <Button variant="outline" size="sm" className="gap-2" onClick={() => setScreeningDialogOpen(true)}>
                        <PhoneCall className="w-4 h-4" />
                        {lang === "ar" ? "تقييم مكالمة هاتفية" : "Phone screening"}
                      </Button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  {([
                    ["field.email", viewApplicant.email],
                    ["field.phone", viewApplicant.phone],
                    ["field.gender", viewApplicant.gender],
                    ["field.nationality", viewApplicant.nationality],
                    ["field.birthDate", viewApplicant.birth_date],
                    ["field.maritalStatus", viewApplicant.marital_status],
                    ["field.currentCity", viewApplicant.current_city],
                    ["field.hasTransport", viewApplicant.has_transport],
                    ["field.jobType", viewApplicant.job_type],
                    ["field.educationLevel", viewApplicant.education_level],
                    ["field.major", viewApplicant.major],
                    ["field.university", viewApplicant.university],
                    ["field.graduationYear", viewApplicant.graduation_year],
                    ["field.gpa", viewApplicant.gpa],
                    ["field.yearsExperience", viewApplicant.years_experience],
                    ["field.currentlyEmployed", viewApplicant.currently_employed],
                    ["field.currentTitle", viewApplicant.current_title],
                    ["field.arabicLevel", viewApplicant.arabic_level],
                    ["field.englishLevel", viewApplicant.english_level],
                    ["field.otherLanguage", viewApplicant.other_language],
                    ["field.currentSalary", viewApplicant.current_salary],
                    ["field.expectedSalary", viewApplicant.expected_salary],
                    ["field.availableDate", viewApplicant.available_date],
                    ["field.hearAbout", viewApplicant.hear_about],
                    ["field.facilityManagementExp", (selectedApplicant as any).facility_management_exp],
                  ] as [string, string | null][]).filter(([, val]) => val).map(([key, val]) => (
                    <div key={key} className="border border-border rounded-lg p-2">
                      <p className="text-muted-foreground text-xs">{t(key)}</p>
                      <p className="font-medium">{val}</p>
                    </div>
                  ))}
                </div>

                {viewApplicant.linkedin && (
                  <div className="border border-border rounded-lg p-2">
                    <p className="text-muted-foreground text-xs">{t("field.linkedin")}</p>
                    {(() => {
                      const url = viewApplicant.linkedin || "";
                      const safe = /^https?:\/\//i.test(url);
                      return safe ? (
                        <a href={url} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline text-sm">{url}</a>
                      ) : (
                        <span className="text-sm text-muted-foreground break-all">{url}</span>
                      );
                    })()}
                  </div>
                )}

                {viewApplicant.self_summary && (
                  <div className="border border-border rounded-lg p-3">
                    <p className="text-muted-foreground text-xs mb-1">{t("field.selfSummary")}</p>
                    <p className="text-sm">{viewApplicant.self_summary}</p>
                  </div>
                )}

                {viewApplicant.current_tasks && (
                  <div className="border border-border rounded-lg p-3">
                    <p className="text-muted-foreground text-xs mb-1">{t("field.currentTasks")}</p>
                    <p className="text-sm">{viewApplicant.current_tasks}</p>
                  </div>
                )}

                {viewApplicant.other_experience && (
                  <div className="border border-border rounded-lg p-3">
                    <p className="text-muted-foreground text-xs mb-1">{t("field.otherExperience")}</p>
                    <p className="text-sm">{viewApplicant.other_experience}</p>
                  </div>
                )}

                {!!(selectedApplicant as any).extra_fields && Object.keys((selectedApplicant as any).extra_fields).length > 0 && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium">{lang === "ar" ? "حقول إضافية" : "Extra fields"}</label>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      {Object.entries((selectedApplicant as any).extra_fields as Record<string, string>).map(([key, val]) => (
                        <div key={key} className="border border-border rounded-lg p-2">
                          <p className="text-muted-foreground text-xs">{key}</p>
                          <p className="font-medium">{val}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Attachments */}
                <div className="space-y-2">
                  <label className="text-sm font-medium flex items-center gap-2"><FileText className="w-4 h-4" />{t("dash.attachments")}</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {([
                      ["field.resume", viewApplicant.resume_url],
                      ["field.degreeCopy", viewApplicant.degree_url],
                      ["field.experienceCert", viewApplicant.experience_cert_url],
                      ["field.trainingCerts", viewApplicant.training_certs_url],
                      ["field.otherDocs", viewApplicant.other_docs_url],
                    ] as [string, string | null][]).filter(([, val]) => val).map(([key, val]) => (
                      <button key={key} onClick={async () => {
                        const v = (val || "").trim();
                        if (/^https?:\/\//i.test(v)) { window.open(v, "_blank"); return; }
                        const { data } = await supabase.storage.from("resumes").createSignedUrl(v, 3600);
                        if (data?.signedUrl) window.open(data.signedUrl, "_blank");
                        else toast.error("Could not open file");
                      }} className="flex items-center gap-2 border border-border rounded-lg p-2 hover:bg-muted/50 transition-colors text-sm cursor-pointer">
                        <ExternalLink className="w-4 h-4 text-primary shrink-0" />
                        <span className="truncate">{t(key)}</span>
                      </button>
                    ))}
                    {![viewApplicant.resume_url, viewApplicant.degree_url, viewApplicant.experience_cert_url, viewApplicant.training_certs_url, viewApplicant.other_docs_url].some(Boolean) && (
                      <p className="text-muted-foreground text-xs col-span-2">{t("dash.noAttachments")}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">{t("dash.notes")}</label>
                  <Textarea value={editNotes} onChange={e => setEditNotes(e.target.value)} rows={3} />
                  <Button size="sm" onClick={() => saveNotes(viewApplicant.id)} className="gradient-accent text-accent-foreground">{t("dash.saveNotes")}</Button>
                  {!viewApplicant.is_archived ? (
                    <Button size="sm" variant="outline" className="gap-1 text-destructive border-destructive/30" onClick={() => archiveApplicant(viewApplicant.id)}>
                      <Archive className="w-4 h-4" />{lang === "ar" ? "أرشفة" : "Archive"}
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" className="gap-1 text-primary" onClick={() => restoreApplicant(viewApplicant.id)}>
                      <RotateCcw className="w-4 h-4" />{lang === "ar" ? "استعادة" : "Restore"}
                    </Button>
                  )}
                </div>

                <ApplicantResumeExtractionPanel lang={lang} applicantId={viewApplicant.id} applicant={selectedApplicant} />

                <ApplicantEmailHistory applicantId={viewApplicant.id} />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* حوار تأكيد إرسال إيميل للمرشح */}
      {emailDialog && (() => {
        const a = applicants.find(x => x.id === emailDialog.applicantId);
        if (!a) return null;
        return (
          <ApplicantEmailDialog
            open={!!emailDialog}
            onOpenChange={(v) => { if (!v) setEmailDialog(null); }}
            applicantId={a.id}
            applicantName={a.full_name}
            applicantEmail={a.email}
            applicantLanguage={lang as "ar" | "en"}
            positionAr={a.desired_position}
            positionEn={a.desired_position}
            status={emailDialog.status}
          />
        );
      })()}

      {selectedApplicant && (
        <PhoneScreeningDialog
          open={screeningDialogOpen}
          onOpenChange={setScreeningDialogOpen}
          applicantId={selectedApplicant.id}
          applicantName={selectedApplicant.full_name}
          applicantPhone={selectedApplicant.phone}
        />
      )}

      {showTransferDialog && (
        <TransferToRecruitmentDialog
          applicants={applicants.filter(a => selectedIds.has(a.id))}
          onClose={() => setShowTransferDialog(false)}
          onTransferred={() => setSelectedIds(new Set())}
        />
      )}

      {showSourceCorrectionDialog && (
        <BulkSourceCorrectionDialog
          applicants={applicants.filter(a => selectedIds.has(a.id))}
          onClose={() => setShowSourceCorrectionDialog(false)}
          onUpdated={() => { setSelectedIds(new Set()); fetchApplicants(); }}
        />
      )}

      {/* Job Form Dialog */}
      <Dialog open={showJobForm} onOpenChange={setShowJobForm}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" dir={dir}>
          <DialogHeader><DialogTitle>{editingJob ? t("dash.editJob") : t("dash.addJob")}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("dash.jobTitle")} *</Label>
                <Input value={jobForm.title_ar} onChange={e => setJobForm(p => ({ ...p, title_ar: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>{t("dash.jobTitleEn")}</Label>
                <Input value={jobForm.title_en} onChange={e => setJobForm(p => ({ ...p, title_en: e.target.value }))} dir="ltr" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("dash.jobLocation")} ({t("dash.arabic")})</Label>
                <Input value={jobForm.location} onChange={e => setJobForm(p => ({ ...p, location: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>{t("dash.jobLocation")} ({t("dash.english")})</Label>
                <Input value={jobForm.location_en} onChange={e => setJobForm(p => ({ ...p, location_en: e.target.value }))} dir="ltr" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("dash.jobType")} ({t("dash.arabic")})</Label>
                <Input value={jobForm.job_type} onChange={e => setJobForm(p => ({ ...p, job_type: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>{t("dash.jobType")} ({t("dash.english")})</Label>
                <Input value={jobForm.job_type_en} onChange={e => setJobForm(p => ({ ...p, job_type_en: e.target.value }))} dir="ltr" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("dash.jobDept")} ({t("dash.arabic")})</Label>
                <Input value={jobForm.department} onChange={e => setJobForm(p => ({ ...p, department: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>{t("dash.jobDept")} ({t("dash.english")})</Label>
                <Input value={jobForm.department_en} onChange={e => setJobForm(p => ({ ...p, department_en: e.target.value }))} dir="ltr" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("dash.nationalityRequired")} ({t("dash.arabic")})</Label>
                <Input value={jobForm.nationality_required} onChange={e => setJobForm(p => ({ ...p, nationality_required: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>{t("dash.nationalityRequired")} ({t("dash.english")})</Label>
                <Input value={jobForm.nationality_required_en} onChange={e => setJobForm(p => ({ ...p, nationality_required_en: e.target.value }))} dir="ltr" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t("dash.jobDesc")}</Label>
              <Textarea value={jobForm.description_ar} onChange={e => setJobForm(p => ({ ...p, description_ar: e.target.value }))} rows={3} />
            </div>
            <div className="space-y-2">
              <Label>{t("dash.jobDescEn")}</Label>
              <Textarea value={jobForm.description_en} onChange={e => setJobForm(p => ({ ...p, description_en: e.target.value }))} rows={3} dir="ltr" />
            </div>
            <div className="space-y-2">
              <Label>{t("dash.jobReq")}</Label>
              <Textarea value={jobForm.requirements_ar} onChange={e => setJobForm(p => ({ ...p, requirements_ar: e.target.value }))} rows={3} />
            </div>
            <div className="space-y-2">
              <Label>{t("dash.jobReqEn")}</Label>
              <Textarea value={jobForm.requirements_en} onChange={e => setJobForm(p => ({ ...p, requirements_en: e.target.value }))} rows={3} dir="ltr" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("jobDetail.experienceRequired")} ({t("dash.arabic")})</Label>
                <Input value={jobForm.experience_required_ar} onChange={e => setJobForm(p => ({ ...p, experience_required_ar: e.target.value }))} placeholder={lang === "ar" ? "مثال: 3 سنوات" : "e.g. 3 years"} />
              </div>
              <div className="space-y-2">
                <Label>{t("jobDetail.experienceRequired")} ({t("dash.english")})</Label>
                <Input value={jobForm.experience_required_en} onChange={e => setJobForm(p => ({ ...p, experience_required_en: e.target.value }))} dir="ltr" placeholder="e.g. 3 years" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("jobDetail.degreeRequired")} ({t("dash.arabic")})</Label>
                <Input value={jobForm.degree_required_ar} onChange={e => setJobForm(p => ({ ...p, degree_required_ar: e.target.value }))} placeholder={lang === "ar" ? "مثال: بكالوريوس هندسة" : "e.g. B.Sc Engineering"} />
              </div>
              <div className="space-y-2">
                <Label>{t("jobDetail.degreeRequired")} ({t("dash.english")})</Label>
                <Input value={jobForm.degree_required_en} onChange={e => setJobForm(p => ({ ...p, degree_required_en: e.target.value }))} dir="ltr" placeholder="e.g. B.Sc Engineering" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t("jobDetail.additionalDetails")} ({t("dash.arabic")})</Label>
              <Textarea value={jobForm.additional_details_ar} onChange={e => setJobForm(p => ({ ...p, additional_details_ar: e.target.value }))} rows={3} />
            </div>
            <div className="space-y-2">
              <Label>{t("jobDetail.additionalDetails")} ({t("dash.english")})</Label>
              <Textarea value={jobForm.additional_details_en} onChange={e => setJobForm(p => ({ ...p, additional_details_en: e.target.value }))} rows={3} dir="ltr" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("dash.vacancyCount")}</Label>
                <Input type="number" min={1} value={jobForm.vacancy_count} onChange={e => setJobForm(p => ({ ...p, vacancy_count: parseInt(e.target.value) || 1 }))} />
              </div>
              <div className="flex items-center gap-3 pt-6">
                <Switch checked={jobForm.is_active} onCheckedChange={v => setJobForm(p => ({ ...p, is_active: v }))} />
                <Label>{jobForm.is_active ? t("dash.jobActive") : t("dash.jobInactive")}</Label>
              </div>
            </div>
            <div className="flex gap-3 justify-end">
              <Button variant="outline" onClick={() => setShowJobForm(false)}>{t("dash.cancel")}</Button>
              <Button onClick={saveJob} className="gradient-accent text-accent-foreground">{t("dash.save")}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showUserForm} onOpenChange={setShowUserForm}>
        <DialogContent dir={dir}>
          <DialogHeader><DialogTitle>{t("dash.addUser")}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t("dash.displayName")}</Label>
              <Input value={newUserName} onChange={e => setNewUserName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t("dash.signupEmail")}</Label>
              <Input value={newUserEmail} onChange={e => setNewUserEmail(e.target.value)} type="email" dir="ltr" />
            </div>
            <div className="space-y-2">
              <Label>{t("dash.signupPassword")}</Label>
              <Input value={newUserPassword} onChange={e => setNewUserPassword(e.target.value)} type="password" dir="ltr" />
            </div>
            <div className="space-y-2">
              <Label>{t("dash.role")}</Label>
              <Select value={newUserRole} onValueChange={setNewUserRole}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLES.map(r => <SelectItem key={r} value={r}>{t(`role.${r}`)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-3 justify-end">
              <Button variant="outline" onClick={() => setShowUserForm(false)}>{t("dash.cancel")}</Button>
              <Button onClick={addUser} className="gradient-accent text-accent-foreground">{t("dash.save")}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Project Form Dialog */}
      <Dialog open={showProjectForm} onOpenChange={(open) => { setShowProjectForm(open); if (!open) setEditingProjectId(null); }}>
        <DialogContent
          dir={dir}
          className="top-2 bottom-2 flex w-[calc(100vw-1rem)] max-w-2xl -translate-y-0 flex-col overflow-hidden p-0 sm:bottom-auto sm:top-[50%] sm:max-h-[90dvh] sm:translate-y-[-50%]"
        >
          <DialogHeader className="shrink-0 border-b px-4 py-4 sm:px-6">
            <DialogTitle>{editingProjectId ? (lang === "ar" ? "تعديل المشروع" : "Edit Project") : t("dash.addProject")}</DialogTitle>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
            <div className="space-y-4 pb-4">
              <div className="space-y-2">
                <Label>{t("dash.projectName")} *</Label>
                <Input value={projectForm.name_ar} onChange={e => setProjectForm(p => ({ ...p, name_ar: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>{t("dash.projectNameEn")}</Label>
                <Input value={projectForm.name_en} onChange={e => setProjectForm(p => ({ ...p, name_en: e.target.value }))} dir="ltr" />
              </div>
              <div className="space-y-2">
                <Label>{t("dash.projectDesc")} ({t("dash.arabic")})</Label>
                <Textarea value={projectForm.description_ar} onChange={e => setProjectForm(p => ({ ...p, description_ar: e.target.value }))} rows={2} />
              </div>
              <div className="space-y-2">
                <Label>{t("dash.projectDesc")} ({t("dash.english")})</Label>
                <Textarea value={projectForm.description_en} onChange={e => setProjectForm(p => ({ ...p, description_en: e.target.value }))} rows={2} dir="ltr" />
              </div>
              <div className="space-y-2">
                <Label>{lang === "ar" ? "شعار المشروع" : "Project Logo"}</Label>
                <div className="space-y-2">
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > MAX_INLINE_IMAGE_SIZE) {
                        toast.error(lang === "ar" ? "حجم الصورة كبير، اختر صورة أصغر من 4MB" : "Image is too large, choose one under 4MB");
                        return;
                      }

                      try {
                        const ext = (file.name.split(".").pop() || "png").toLowerCase();
                        const path = `${crypto.randomUUID()}.${ext}`;
                        const { error: upErr } = await supabase.storage.from("project-logos").upload(path, file, { contentType: file.type, upsert: false });
                        if (upErr) throw upErr;
                        const { data: pub } = supabase.storage.from("project-logos").getPublicUrl(path);
                        setProjectForm(p => ({ ...p, logo_url: pub.publicUrl }));
                        toast.success(lang === "ar" ? "تم رفع الشعار" : "Logo uploaded");
                      } catch {
                        toast.error(lang === "ar" ? "فشل رفع الشعار" : "Logo upload failed");
                      }
                    }}
                    className="cursor-pointer"
                  />
                  <p className="text-xs text-muted-foreground">{lang === "ar" ? "أو أدخل رابط مباشر:" : "Or enter a direct URL:"}</p>
                  <Input value={projectForm.logo_url} onChange={e => setProjectForm(p => ({ ...p, logo_url: e.target.value }))} dir="ltr" placeholder="https://..." />
                  {projectForm.logo_url && (
                    <div className="mt-2 rounded-md border bg-[hsl(var(--muted)/0.3)] p-4 flex items-center justify-center min-h-[140px]">
                      <ProjectLogo
                        path={projectForm.logo_url}
                        alt="Preview"
                        height={projectForm.logo_height}
                        width={projectForm.logo_width}
                        fit={projectForm.logo_fit}
                        radius={projectForm.logo_radius}
                        rotation={projectForm.logo_rotation}
                        padding={projectForm.logo_padding}
                        bgColor={projectForm.logo_bg_color}
                        shadow={projectForm.logo_shadow}
                        border={projectForm.logo_border}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Logo styling controls */}
              <div className="space-y-4 rounded-lg border bg-muted/30 p-4">
                <h4 className="font-semibold text-sm">{lang === "ar" ? "تنسيق الشعار" : "Logo Styling"}</h4>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-xs">{lang === "ar" ? `الارتفاع: ${projectForm.logo_height}px` : `Height: ${projectForm.logo_height}px`}</Label>
                    <Slider min={24} max={200} step={2} value={[projectForm.logo_height]}
                      onValueChange={([v]) => setProjectForm(p => ({ ...p, logo_height: v }))} />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs">{lang === "ar" ? `العرض: ${projectForm.logo_width ?? "تلقائي"}` : `Width: ${projectForm.logo_width ?? "auto"}`}</Label>
                    <Slider min={0} max={300} step={2} value={[projectForm.logo_width ?? 0]}
                      onValueChange={([v]) => setProjectForm(p => ({ ...p, logo_width: v === 0 ? null : v }))} />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs">{lang === "ar" ? `الزوايا: ${projectForm.logo_radius}px` : `Radius: ${projectForm.logo_radius}px`}</Label>
                    <Slider min={0} max={100} step={1} value={[projectForm.logo_radius]}
                      onValueChange={([v]) => setProjectForm(p => ({ ...p, logo_radius: v }))} />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs">{lang === "ar" ? `الحشوة: ${projectForm.logo_padding}px` : `Padding: ${projectForm.logo_padding}px`}</Label>
                    <Slider min={0} max={40} step={1} value={[projectForm.logo_padding]}
                      onValueChange={([v]) => setProjectForm(p => ({ ...p, logo_padding: v }))} />
                  </div>
                  <div className="space-y-2 col-span-2">
                    <Label className="text-xs">{lang === "ar" ? `الدوران: ${projectForm.logo_rotation}°` : `Rotation: ${projectForm.logo_rotation}°`}</Label>
                    <Slider min={-180} max={180} step={1} value={[projectForm.logo_rotation]}
                      onValueChange={([v]) => setProjectForm(p => ({ ...p, logo_rotation: v }))} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-xs">{lang === "ar" ? "طريقة العرض" : "Object Fit"}</Label>
                    <Select value={projectForm.logo_fit} onValueChange={(v) => setProjectForm(p => ({ ...p, logo_fit: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="contain">{lang === "ar" ? "احتواء" : "Contain"}</SelectItem>
                        <SelectItem value="cover">{lang === "ar" ? "تغطية" : "Cover"}</SelectItem>
                        <SelectItem value="fill">{lang === "ar" ? "ملء" : "Fill"}</SelectItem>
                        <SelectItem value="scale-down">{lang === "ar" ? "تصغير" : "Scale Down"}</SelectItem>
                        <SelectItem value="none">{lang === "ar" ? "بدون" : "None"}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs">{lang === "ar" ? "لون الخلفية" : "Background Color"}</Label>
                    <div className="flex gap-2">
                      <Input type="color" value={projectForm.logo_bg_color || "#ffffff"}
                        onChange={e => setProjectForm(p => ({ ...p, logo_bg_color: e.target.value }))}
                        className="h-10 w-16 p-1 cursor-pointer" />
                      <Input value={projectForm.logo_bg_color} placeholder={lang === "ar" ? "شفاف" : "Transparent"}
                        onChange={e => setProjectForm(p => ({ ...p, logo_bg_color: e.target.value }))} dir="ltr" />
                      {projectForm.logo_bg_color && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => setProjectForm(p => ({ ...p, logo_bg_color: "" }))}>×</Button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-6">
                  <div className="flex items-center gap-2">
                    <Switch checked={projectForm.logo_shadow}
                      onCheckedChange={(v) => setProjectForm(p => ({ ...p, logo_shadow: v }))} />
                    <Label className="text-xs">{lang === "ar" ? "ظل" : "Shadow"}</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch checked={projectForm.logo_border}
                      onCheckedChange={(v) => setProjectForm(p => ({ ...p, logo_border: v }))} />
                    <Label className="text-xs">{lang === "ar" ? "إطار" : "Border"}</Label>
                  </div>
                  <Button type="button" variant="outline" size="sm" className="ms-auto"
                    onClick={() => setProjectForm(p => ({
                      ...p, logo_height: 64, logo_width: null, logo_fit: "contain",
                      logo_radius: 12, logo_rotation: 0, logo_padding: 0,
                      logo_bg_color: "", logo_shadow: false, logo_border: false,
                    }))}>
                    {lang === "ar" ? "إعادة ضبط" : "Reset"}
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 justify-end gap-3 border-t bg-background px-4 py-4 sm:px-6">
            <Button variant="outline" onClick={() => setShowProjectForm(false)}>{t("dash.cancel")}</Button>
            <Button onClick={saveProject} className="gradient-accent text-accent-foreground">{t("dash.save")}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Permissions Dialog */}
      {permDialogUser && (
        <UserPermissionsDialog
          open={!!permDialogUser}
          onOpenChange={(open) => !open && setPermDialogUser(null)}
          userId={permDialogUser.id}
          userName={permDialogUser.name}
          userRole={permDialogUser.role}
        />
      )}

      {/* Reset Password Dialog */}
      {resetPasswordUser && (
        <ResetPasswordDialog
          open={!!resetPasswordUser}
          onOpenChange={(open) => !open && setResetPasswordUser(null)}
          userName={resetPasswordUser.name}
          onSubmit={(newPassword) => resetUserPassword(resetPasswordUser.id, newPassword)}
        />
      )}
      </Suspense>
    </div>
  );
};

export default DashboardPage;
