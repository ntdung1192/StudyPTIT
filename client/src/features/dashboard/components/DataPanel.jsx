import { errorMessage } from '../../schedule/scheduleUtils';

export function SkeletonRows({ count = 3 }) {
  return (
    <div className="sd-skeleton-list" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div className="sd-skeleton-row" key={index}>
          <span className="sd-skeleton sd-skeleton-chip" />
          <span className="sd-skeleton-lines">
            <span className="sd-skeleton" />
            <span className="sd-skeleton sd-skeleton-short" />
          </span>
        </div>
      ))}
    </div>
  );
}

export function ErrorBlock({ error, onRetry }) {
  return (
    <div className="sd-error" role="alert">
      <p>{errorMessage(error)}</p>
      <button type="button" className="sd-btn" onClick={onRetry}>
        Thử lại
      </button>
    </div>
  );
}

/**
 * Khối dữ liệu của Dashboard với đủ 3 trạng thái: đang tải (skeleton), lỗi (kèm nút Thử lại)
 * và rỗng (thông điệp + nút điều hướng). `state` là kết quả của `useAsyncData`.
 */
export default function DataPanel({ title, subtitle, aside, state, isEmpty, empty, children }) {
  const isInitialLoading = state.isLoading && !state.data;
  let body;
  if (isInitialLoading) body = <SkeletonRows />;
  else if (state.error) body = <ErrorBlock error={state.error} onRetry={state.reload} />;
  else if (state.data && isEmpty(state.data)) body = <div className="sd-empty">{empty}</div>;
  else if (state.data) body = children(state.data);

  return (
    <section className="content-panel" aria-busy={isInitialLoading}>
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        {aside}
      </div>
      {body}
    </section>
  );
}
