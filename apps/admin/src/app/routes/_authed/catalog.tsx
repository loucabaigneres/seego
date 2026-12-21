import { createFileRoute } from '@tanstack/react-router';
import { CatalogPage } from '@/features/catalog/components/CatalogPage';

export const Route = createFileRoute('/_authed/catalog')({
  component: CatalogPage,
});
