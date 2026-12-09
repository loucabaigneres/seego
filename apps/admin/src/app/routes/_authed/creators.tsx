import { createFileRoute } from '@tanstack/react-router';
import { CreatorsPage } from '@/features/creators/components/CreatorsPage';

export const Route = createFileRoute('/_authed/creators')({
  component: CreatorsPage,
});
