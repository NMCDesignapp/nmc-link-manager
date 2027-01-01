import { AppLoader } from '@/components/app-loader';

// Covers server component navigation while the shared AppDataProvider stays mounted.
export default function Loading() {
  return <AppLoader show />;
}
