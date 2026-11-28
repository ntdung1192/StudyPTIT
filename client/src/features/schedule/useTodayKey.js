import { useEffect, useState } from 'react';
import { dateKeyOf } from './scheduleUtils';

/** Ngày hôm nay (`YYYY-MM-DD`) theo múi giờ tài khoản; tự cập nhật khi qua nửa đêm. */
export function useTodayKey(timeZone) {
  const [todayKey, setTodayKey] = useState(() => dateKeyOf(new Date(), timeZone));

  useEffect(() => {
    const update = () => setTodayKey(dateKeyOf(new Date(), timeZone));
    update();
    const timer = setInterval(update, 60000);
    return () => clearInterval(timer);
  }, [timeZone]);

  return todayKey;
}
