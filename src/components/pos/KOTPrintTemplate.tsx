import React from 'react';

interface KOTItem {
    item_id: string;
    item_name: string;
    variant_name?: string;
    quantity: number;
    original_quantity?: number;
    instructions?: string;
    addons?: Array<{
        addon_id: string;
        addon_name: string;
        quantity: number;
        price: number;
    }>;
}

interface KOTPrintProps {
    kot: {
        kot_number: string;
        order_id: string;
        department_id: string;
        table_number?: string;
        order_type: string;
        customer_name?: string;
        items: KOTItem[];
        created_at: string;
        status: string;
        ticket_type?: string;
    };
    restaurantName?: string;
    departmentName?: string;
}

const KOTPrintTemplate: React.FC<KOTPrintProps> = ({ kot, restaurantName, departmentName }) => {
    const formatTime = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
        });
    };

    return (
        <div className="kot-print-template" style={{
            width: '80mm',
            fontFamily: 'monospace',
            fontSize: '12px',
            padding: '10px',
            backgroundColor: 'white',
            color: 'black'
        }}>
            {/* Header */}
            <div style={{ textAlign: 'center', borderBottom: '2px dashed black', paddingBottom: '10px', marginBottom: '10px' }}>
                <h2 style={{ margin: '0', fontSize: '18px', fontWeight: 'bold' }}>
                    {restaurantName || 'RESTAURANT'}
                </h2>
                <h3 style={{ margin: '5px 0', fontSize: '16px', fontWeight: 'bold' }}>
                    KITCHEN ORDER TICKET
                </h3>
                {departmentName && (
                    <div style={{ fontSize: '14px', fontWeight: 'bold', marginTop: '5px' }}>
                        {departmentName.toUpperCase()}
                    </div>
                )}
                {kot.ticket_type === 'MODIFY' && (
                    <div style={{
                        marginTop: '10px',
                        fontSize: '14px',
                        fontWeight: 'bold',
                        color: 'black',
                        border: '2px solid black',
                        padding: '4px'
                    }}>
                        MODIFIED/UPDATED KOT
                    </div>
                )}
            </div>

            {/* KOT Info */}
            <div style={{ marginBottom: '10px', fontSize: '11px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                    <strong>KOT No:</strong>
                    <span>{kot.kot_number}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                    <strong>Time:</strong>
                    <span>{formatTime(kot.created_at)}</span>
                </div>
                {kot.table_number && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                        <strong>Table:</strong>
                        <span>{kot.table_number}</span>
                    </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                    <strong>Type:</strong>
                    <span>{kot.order_type}</span>
                </div>
                {kot.customer_name && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                        <strong>Customer:</strong>
                        <span>{kot.customer_name}</span>
                    </div>
                )}
            </div>

            {/* Items Section */}
            <div style={{ borderTop: '2px solid black', borderBottom: '2px solid black', padding: '10px 0' }}>
                <div style={{ fontWeight: 'bold', marginBottom: '8px', fontSize: '13px' }}>
                    ITEMS:
                </div>

                {kot.items && kot.items.length > 0 ? (
                    kot.items.map((item, index) => (
                        <div key={index} style={{ marginBottom: '12px', paddingBottom: '8px', borderBottom: '1px dashed #ccc' }}>
                            {/* Item Name and Quantity Row */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '14px' }}>
                                <div style={{ flex: 1, fontWeight: 'bold' }}>
                                    {item.item_name}
                                </div>
                                <div style={{ minWidth: '40px', textAlign: 'right', fontWeight: 'bold' }}>
                                    {Number(item.quantity) % 1 === 0 ? Number(item.quantity).toFixed(0) : Number(item.quantity).toFixed(2)}
                                </div>
                            </div>

                            {/* Variant & Addons */}
                            {(item.variant_name || (item.addons && item.addons.length > 0)) && (
                                <div style={{ marginLeft: '10px', fontSize: '11px', color: '#555', marginBottom: '4px' }}>
                                    {item.variant_name && <span>Size: {item.variant_name} </span>}
                                    {item.addons && item.addons.length > 0 && (
                                        <span>Addons: {item.addons.map(a => a.addon_name).join(', ')}</span>
                                    )}
                                </div>
                            )}

                            {/* Instructions */}
                            {item.instructions && (
                                <div style={{
                                    marginLeft: '10px',
                                    fontSize: '11px',
                                    fontStyle: 'italic',
                                    marginBottom: '4px'
                                }}>
                                    Note: {item.instructions}
                                </div>
                            )}

                            {/* Change Section for Modifications */}
                            {item.original_quantity !== undefined && Number(item.original_quantity) !== Number(item.quantity) && (
                                <div style={{
                                    marginTop: '5px',
                                    borderTop: '1px dotted black',
                                    paddingTop: '3px'
                                }}>
                                    <div style={{ display: 'flex', fontSize: '11px', fontWeight: 'bold' }}>
                                        <div style={{ flex: 1 }}>Change</div>
                                        <div style={{ width: '40px', textAlign: 'center' }}>Old</div>
                                        <div style={{ width: '40px', textAlign: 'center' }}>New</div>
                                    </div>
                                    <div style={{ display: 'flex', fontSize: '12px' }}>
                                        <div style={{ flex: 1 }}>Quantity</div>
                                        <div style={{ width: '40px', textAlign: 'center' }}>
                                            {Number(item.original_quantity) % 1 === 0 ? Number(item.original_quantity).toFixed(0) : Number(item.original_quantity).toFixed(2)}
                                        </div>
                                        <div style={{ width: '40px', textAlign: 'center', fontWeight: 'bold' }}>
                                            {Number(item.quantity) % 1 === 0 ? Number(item.quantity).toFixed(0) : Number(item.quantity).toFixed(2)}
                                        </div>
                                    </div>
                                    {Number(item.quantity) === 0 && (
                                        <div style={{ fontSize: '11px', fontWeight: 'bold', color: 'black', textAlign: 'right', marginTop: '2px' }}>
                                            *** CANCELLED ***
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    ))
                ) : (
                    <div style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
                        NO ITEMS
                    </div>
                )}
            </div>

            {/* Footer */}
            <div style={{ marginTop: '10px', textAlign: 'center', fontSize: '10px' }}>
                <div style={{ marginBottom: '5px' }}>
                    Total Items: {kot.items?.length || 0}
                </div>
                <div style={{ marginTop: '10px', borderTop: '1px dashed black', paddingTop: '10px' }}>
                    Status: {kot.status}
                </div>
            </div>

            {/* Cut Line */}
            <div style={{
                marginTop: '15px',
                textAlign: 'center',
                fontSize: '10px',
                borderTop: '1px dashed black',
                paddingTop: '5px'
            }}>
                ✂ -------------------------------- ✂
            </div>
        </div>
    );
};

export default KOTPrintTemplate;
