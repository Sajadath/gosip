import { getMonthName, parseUtcFromIso } from "@/lib/helperFn";

function DateLabel({ date }: { date: string }) {
  const { hour, minute, day, month } = parseUtcFromIso(date);
  const monthName = getMonthName(month);

  return (
    <div className="text-[9px] flex flex-col-reverse items-end gap-1 text-primarry/40 ">
      <span>
        {day < 10 && 0}
        {day}
        <span> </span>
        {monthName}
      </span>
      <span>
        {hour < 10 && 0}
        {hour}
        <span>:</span>
        {minute < 10 && 0}
        {minute}
      </span>
    </div>
  );
}

export default DateLabel;
