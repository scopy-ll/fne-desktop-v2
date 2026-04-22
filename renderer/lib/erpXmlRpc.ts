import { InvoiceItem } from "./types"

declare global {
  interface Window {
    ipc: {
      send: (channel: string, value: unknown) => void
      on: (channel: string, callback: (...args: unknown[]) => void) => () => void
      invoke: (channel: string, ...args: unknown[]) => Promise<any>
    }
  }
}

export async function fetchInvoices(): Promise<(InvoiceItem)[]> {
  try {
    const res = await window.ipc.invoke('fetch-records')

    if (res && res.ok && Array.isArray(res.data)) {
      // Les données sont déjà mappées depuis background.ts avec la nouvelle architecture
      // ou utilisent l'ancienne structure
      // const parsedData = res.data.map((d: any) => {
      //   // Si c'est déjà la nouvelle structure (InvoiceItem avec champs supplémentaires)
      //   if (d.invoiceType !== undefined) {
      //     return d
      //   }

      //   // Sinon, mapper depuis l'ancienne structure
      //   return {
      //     invoiceType: d.invoice_type || d.move_type || 'sale',
      //     paymentMethod: d.payment_method || 'cash',
      //     template: d.template || 'B2C',
      //     isRne: d.is_rne || false,
      //     rne: d.rne === false ? null : d.rne,
      //     clientNcc: d.client_ncc === false ? null : d.client_ncc,
      //     clientCompanyName: d.client_company_name || '',
      //     clientPhone: d.client_phone || '',
      //     clientEmail: d.client_email || '',
      //     clientSellerName: d.client_seller_name === false ? null : d.client_seller_name,
      //     pointOfSale: d.point_of_sale || '',
      //     establishment: d.establishment || '',
      //     commercialMessage: d.commercial_message === false ? null : d.commercial_message,
      //     footer: d.footer === false ? null : d.footer,
      //     foreignCurrency: d.foreign_currency === false ? null : d.foreign_currency,
      //     foreignCurrencyRate: d.foreign_currency_rate || 1,
      //     items: d.items === false ? [] : (typeof d.items === 'string' ? JSON.parse(d.items) : d.items) || [],
      //     discount: d.discount || null,
      //     // Champs internes
      //     id: d.id || 0,
      //     reference: d.reference === false ? '-' : d.reference || d.name || '-',
      //     token: d.token === false ? '-' : d.token || '-',
      //     display_name: d.display_name || d.name || '-',
      //     transfer_state: d.transfer_state || d.state || 'pending',
      //     certified_state: d.certified_state || 'not_certified',
      //     transfer_date: d.transfer_date || d.date || new Date().toISOString(),
      //     certified_date: d.certified_date || null,
      //   }
      // })

      // Filtrer par transfer_state === 'sent' si nécessaire
      // const filterData = parsedData.filter((d: any) => d.transfer_state === 'sent')

      // console.log('----parsedData----', res.data)

      return res.data as InvoiceItem[]
    }
    console.error('fetch-records error', res)
    return []
  } catch (e) {
    console.error('Failed to fetch via IPC', e)
    return []
  }
}

export async function updateInvoiceRecord(id: number, fields: Record<string, any>) {
  try {
    const res = await window.ipc.invoke('update-record', { id, fields })
    console.log('----update-record----', res);

    return res && res.ok
  } catch (e) {
    console.error('Failed to update via IPC', e)
    return false
  }
}

export async function syncInvoices(): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await window.ipc.invoke('sync-invoices')
    if (res && res.ok){
      // console.log('----original-invoices----', res.original_records);
      // console.log('----mapped-invoices----', res.mapped_records);
      return { ok: true }
    }
    return { ok: false, error: res?.error || 'Échec de synchronisation (raison inconnue)' }
  } catch (e) {
    console.error('Failed to sync via IPC', e)
    return { ok: false, error: (e as Error)?.message || 'Échec IPC lors de la synchronisation' }
  }
}

export default {
  fetchInvoices,
  updateInvoiceRecord,
  syncInvoices,
}
