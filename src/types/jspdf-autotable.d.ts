declare module 'jspdf-autotable' {
  interface jsPDF {
    autoTable: (options: any) => jsPDF;
  }
}