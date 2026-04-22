export type CustomTax = {
    name: string
    amount: number
}

export type Item = {
    taxes: 'TVA' | 'TVAB' | 'TVAC' | 'TVAD' | string
    customTaxes?: CustomTax[] | null
    reference?: string | null
    description: string
    quantity: number
    amount: number
    discount?: number | null
    measurementUnit?: string | null
}

export type InvoiceItem = {
    id: number
    invoiceType: 'sale' | 'purchase' | string
    certifiedState: 'certified' | 'not_certified' | string
    paymentMethod:
    | 'cash'
    | 'card'
    | 'check'
    | 'mobile-money'
    | 'transfer'
    | 'deferred'
    | string
    template: 'B2B' | 'B2F' | 'B2G' | 'B2C' | string

    isRne: boolean
    rne: string | null
    reference: string

    clientNcc: string | null
    clientCompanyName: string
    clientPhone: string
    clientEmail: string
    clientSellerName?: string | null

    pointOfSale: string
    establishment: string
    commercialMessage?: string | null
    footer?: string | null

    foreignCurrency?:
    | 'XOF'
    | 'USD'
    | 'EUR'
    | 'JPY'
    | 'CAD'
    | 'GBP'
    | 'AUD'
    | 'CNH'
    | 'CHF'
    | 'HKD'
    | 'NZD'
    | null
    foreignCurrencyRate: number

    items: Item[]
    discount?: number | null

    // Local DB fields
    addedToDbDate?: string | null
}

export type Workstation = {
    tag: 'principal' | 'secondaire'
    mac_address: string | null
    mac: string | null
    created_at: string
    firstname: string
    lastname: string
    id: number
}

export type User = {
    id: number
    lastname: string
    username: string
    firstname: string
    customer_id: number
    mac_address: string
    tag: 'principal' | 'secondaire'
    customer: {
        id: number
        adress: string
        licence_id: number
        company_name: string
        is_activated: boolean
        licence_expiration: number
        logo: { url: string } | null
        is_licence_activated: boolean,
        licence: {
            id: number
            label: string
            cost: number
            number_of_month: number
            max_workstation: number
        }
    }
}
