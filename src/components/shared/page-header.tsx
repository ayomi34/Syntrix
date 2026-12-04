import { Container } from "@/components/layout/container";

/**
 * Kaggle-style page header: a white band with a hairline rule underneath,
 * a bold title, muted supporting copy and actions on the right that stack
 * below the title on phones.
 */
export function PageHeader({
  title,
  description,
  actions,
  breadcrumb,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  breadcrumb?: React.ReactNode;
}) {
  return (
    <div className="page-header">
      <Container className="py-6 md:py-8">
        {breadcrumb ? (
          <div className="mb-3 text-sm text-slate-500">{breadcrumb}</div>
        ) : null}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              {title}
            </h1>
            {description ? (
              <p className="mt-2 text-sm leading-6 text-slate-600 sm:text-[15px] sm:leading-7">{description}</p>
            ) : null}
          </div>
          {actions ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
          ) : null}
        </div>
      </Container>
    </div>
  );
}
