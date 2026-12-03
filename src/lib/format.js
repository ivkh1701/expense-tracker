// en-IN gives lakh/crore grouping: 123456.78 -> ₹1,23,456.78
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
export const formatINR = (n) => inr.format(n);

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
export const formatDate = (ms) => dateFmt.format(ms);

const dateTimeFmt = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
export const formatDateTime = (ms) => dateTimeFmt.format(ms);
