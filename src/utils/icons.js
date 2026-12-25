import {
  HeartPulse,
  Gamepad2,
  Gift,
  Utensils,
  Repeat,
  Car,
  Zap,
  Laptop,
  Briefcase,
  ShoppingBag,
  Home,
  GraduationCap,
  Plane,
  Coffee,
  Music,
  Smartphone,
  Shield,
  Dumbbell,
  CreditCard,
  Landmark,
  Banknote,
  Wallet,
  Coins,
  TrendingUp,
  Sparkles,
  Tag,
  ArrowLeftRight,
  PiggyBank,
} from 'lucide-react';

export const ICON_MAP = {
  HeartPulse,
  Gamepad2,
  Gift,
  Utensils,
  Repeat,
  Car,
  Zap,
  Laptop,
  Briefcase,
  ShoppingBag,
  Home,
  GraduationCap,
  Plane,
  Coffee,
  Music,
  Smartphone,
  Shield,
  Dumbbell,
  CreditCard,
  Landmark,
  Banknote,
  Wallet,
  Coins,
  TrendingUp,
  Sparkles,
  Tag,
  ArrowLeftRight,
  PiggyBank,
};

export const CATEGORY_ICON_OPTIONS = [
  'Utensils',
  'HeartPulse',
  'Gamepad2',
  'Gift',
  'Repeat',
  'Car',
  'Zap',
  'Laptop',
  'Briefcase',
  'ShoppingBag',
  'Home',
  'GraduationCap',
  'Plane',
  'Coffee',
  'Music',
  'Smartphone',
  'Shield',
  'Dumbbell',
  'TrendingUp',
  'PiggyBank',
  'Tag',
];

export const ACCOUNT_ICON_OPTIONS = [
  'Banknote',
  'Landmark',
  'Wallet',
  'Coins',
  'CreditCard',
  'PiggyBank',
  'Shield',
];

export const COLOR_PALETTE = [
  '#10B981', // Emerald
  '#3B82F6', // Slate Blue
  '#0EA5E9', // Sky
  '#14B8A6', // Teal
  '#F59E0B', // Amber
  '#F97316', // Orange
  '#EF4444', // Soft Red
  '#EC4899', // Rose
  '#6366F1', // Indigo
  '#64748B', // Slate
];

export function getIconComponent(name) {
  return ICON_MAP[name] || Tag;
}
