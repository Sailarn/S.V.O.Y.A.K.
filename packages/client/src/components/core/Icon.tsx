import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleSlash,
  Coins,
  Copy,
  Crop,
  Crosshair,
  Download,
  Eye,
  FilePlus,
  FolderOpen,
  Gavel,
  Globe,
  Hammer,
  Hand,
  Hourglass,
  Image,
  Info,
  Keyboard,
  LayoutGrid,
  Link,
  ListTree,
  Lock,
  LogOut,
  type LucideIcon,
  Maximize,
  MessageSquare,
  Minimize,
  Package,
  PanelLeft,
  Pause,
  Pencil,
  Play,
  Plus,
  QrCode,
  Redo2,
  RefreshCw,
  Save,
  ScanQrCode,
  Scissors,
  Send,
  Settings,
  Shield,
  Square,
  Trash2,
  TriangleAlert,
  Trophy,
  Undo2,
  Upload,
  User,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/cn';

/** Lucide (ISC), listed by hand so the bundle only carries glyphs the product uses. */
const ICONS = {
  'arrow-left': ArrowLeft,
  'arrow-right': ArrowRight,
  'book-open': BookOpen,
  bookmark: Bookmark,
  check: Check,
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-up': ChevronUp,
  'circle-slash': CircleSlash,
  coins: Coins,
  copy: Copy,
  crosshair: Crosshair,
  eye: Eye,
  'file-plus': FilePlus,
  'folder-open': FolderOpen,
  gavel: Gavel,
  globe: Globe,
  hammer: Hammer,
  hand: Hand,
  hourglass: Hourglass,
  image: Image,
  info: Info,
  keyboard: Keyboard,
  'layout-grid': LayoutGrid,
  link: Link,
  lock: Lock,
  'list-tree': ListTree,
  'log-out': LogOut,
  maximize: Maximize,
  'message-square': MessageSquare,
  minimize: Minimize,
  package: Package,
  'panel-left': PanelLeft,
  pause: Pause,
  pencil: Pencil,
  play: Play,
  crop: Crop,
  scissors: Scissors,
  'qr-code': QrCode,
  'scan-qr-code': ScanQrCode,
  plus: Plus,
  download: Download,
  undo: Undo2,
  upload: Upload,
  redo: Redo2,
  'refresh-cw': RefreshCw,
  save: Save,
  send: Send,
  settings: Settings,
  shield: Shield,
  square: Square,
  trash: Trash2,
  'triangle-alert': TriangleAlert,
  trophy: Trophy,
  user: User,
  'user-plus': UserPlus,
  users: Users,
  'volume-2': Volume2,
  'volume-x': VolumeX,
  'wifi-off': WifiOff,
  x: X,
  zap: Zap,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export interface IconProps {
  name: IconName;
  /** 16 inline, 20 default, 24 in large controls. */
  size?: number;
  /** 2 is the brand default; 2.25 only for TV-scale glyphs. */
  strokeWidth?: number;
  /** Set for a standalone meaningful icon; omit inside a labelled button. */
  title?: string;
  className?: string;
}

export function Icon({ name, size = 20, strokeWidth = 2, title, className }: IconProps) {
  const Glyph = ICONS[name];
  return (
    <Glyph
      size={size}
      strokeWidth={strokeWidth}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      className={cn('block shrink-0', className)}
    >
      {title ? <title>{title}</title> : null}
    </Glyph>
  );
}
