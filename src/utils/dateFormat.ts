export const formatDateToIndian = (
    dateString: string | Date,
    options?: Intl.DateTimeFormatOptions
): string => {
    if (!dateString) return "—";

    const date = new Date(dateString);
    if (isNaN(date.getTime())) return "—";

    const formatOptions: Intl.DateTimeFormatOptions = options ?? {
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
    };

    return date.toLocaleDateString("en-IN", formatOptions);
};

export const formatDateTimeToIndian = (
    dateString: string | Date,
    options?: Intl.DateTimeFormatOptions
): string => {
    if (!dateString) return "—";

    const date = new Date(dateString);
    if (isNaN(date.getTime())) return "—";

    const formatOptions: Intl.DateTimeFormatOptions = options ?? {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    };

    return date.toLocaleString("en-IN", formatOptions);
};