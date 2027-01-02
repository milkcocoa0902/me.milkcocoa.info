const formatter = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
});

export function formatArticleDate(value: string) {
    const instant = new Date(value);
    if (Number.isNaN(instant.getTime())) return undefined;

    const {year, month, day, hour, minute} = Object.fromEntries(
        formatter.formatToParts(instant).map(({type, value}) => [type, value]),
    );
    const date = `${year}-${month}-${day}`;
    return {
        iso: instant.toISOString(),
        date,
        dateTime: `${date} ${hour}:${minute}`,
    };
}
