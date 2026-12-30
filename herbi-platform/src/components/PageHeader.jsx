/**
 * Consistent editorial page header:
 * eyebrow chip + display title + subtitle, with optional right-side actions.
 */
export default function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <header className="page-header">
      <div className="page-header-main">
        {eyebrow && (
          <span className="page-eyebrow">
            <span className="page-eyebrow-dot" />
            {eyebrow}
          </span>
        )}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}
