import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, CheckCircle, XCircle, Star, Cake, LogIn, LogOut, Clock, FileText, Edit, X } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useBranch } from '@/contexts/BranchContext';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Plus } from 'lucide-react';


interface PunchSummary {
    punches: number;
    breaks: string;
    worked: string;
}

interface DayPunch {
    in: string;
    out: string;
    flagged: boolean;
}

interface IndividualPunch {
    id: number;
    time: string;
    type: 'IN' | 'OUT';
    index: number;
    punch_time: Date;
}

// This is the main interface for a single day's data
interface DayData {
    punches: DayPunch[];
    individualPunches: IndividualPunch[];
    summary: PunchSummary;
    // You can also add the optional properties
    status?: 'holiday' | 'leave' | 'off';
    statusText?: string;
    birthdays?: { name: string; employee_code: string }[];
    // ... any other properties a day object might have
}

// This defines the shape of the main calendar data object
// It's an object where keys are date strings (e.g., "2025-07-25")
// and values are DayData objects.
type EmployeeCalendarData = Record<string, DayData>;

interface Holiday {
    id: number;
    name: string;
    start_date: string; // Comes from DB as string
    end_date: string | null;
    type: string;
}

// Updated interface for new holiday structure
interface HolidayWithMaster {
    id: number;
    name: string;
    start_date: string;
    end_date: string | null;
    type: string;
    holiday_masters?: {
        name: string;
        type: string;
        description: string;
    }[];
}


interface WorkWeek {
    monday: boolean;
    tuesday: boolean;
    wednesday: boolean;
    thursday: boolean;
    friday: boolean;
    saturday: boolean;
    sunday: boolean;
}

interface Shift {
    start_time: string;
    end_time: string;
}

// This describes the shape of the data returned for a single employee's shift
interface EmployeeShiftData {
    shifts: Shift[];         // Supabase returns this as an array
    work_weeks: WorkWeek[];  // Supabase also returns this as an array
}

interface LegendItemProps {
    colorClass: string;
    label: string;
    icon?: React.ElementType; // The '?' makes this prop optional
}
// --- HELPER FUNCTIONS ---
const getDaysInMonth = (year, month) => {
    return new Date(year, month + 1, 0).getDate();
};

const getFirstDayOfMonth = (year, month) => {
    return new Date(year, month, 1).getDay();
};

// --- COMPONENTS ---

const LegendItem = ({ colorClass, icon: Icon, label }: LegendItemProps) => (
    <div className="flex items-center space-x-2 px-2 py-1 rounded-lg hover:bg-gray-50 transition-colors duration-200">
        <div className={`w-4 h-4 rounded-md shadow-sm ${colorClass}`}></div>
        {/* This logic correctly handles the optional icon */}
        {Icon && <Icon className="w-4 h-4 text-gray-600" />}
        <span className="text-sm font-medium text-gray-700">{label}</span>
    </div>
);

const StatCard = ({ title, value, subValue, bgColor = 'bg-gray-100', valueColor = 'text-gray-900' }) => (
    <div className={`p-2 rounded-lg ${bgColor}`}>
        <p className="text-xs text-gray-500">{title}</p>
        <p className={`text-lg font-bold ${valueColor}`}>{value}</p>
        {subValue && <p className="text-xs text-gray-500">{subValue}</p>}
    </div>
);

const OtStat = ({ title, value, color }) => (
    <div>
        <p className="text-xs text-gray-500">{title}</p>
        <p className={`text-sm font-semibold ${color}`}>{value}</p>
    </div>
);

const PunchEditModal = ({ date, punches, editingPunch, onClose, onEdit, onSubmit, onAddPunch, canAddPunch }) => {
    const [editData, setEditData] = useState({ time: '', reason: '' });
    const [showAddForm, setShowAddForm] = useState(false);
    const [addData, setAddData] = useState({ time: '', reason: '' });

    const handleSubmit = () => {
        if (!editData.time || !editData.reason) {
            alert('Please fill all fields');
            return;
        }
        onSubmit(editingPunch, editData.time, editData.reason);
    };

    const handleAddSubmit = () => {
        if (!addData.time || !addData.reason) {
            alert('Please fill all fields');
            return;
        }
        onAddPunch(date, addData.time, addData.reason);
        setShowAddForm(false);
        setAddData({ time: '', reason: '' });
    };

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl p-6 sm:p-8 max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-200">
                <div className="flex justify-between items-center mb-6">
                    <div>
                        <h3 className="text-xl font-bold text-gray-800">Punch Records</h3>
                        <p className="text-sm text-gray-500 mt-1">{new Date(date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
                    </div>
                    <div className="flex items-center gap-3">
                        {canAddPunch && (
                            <Button
                                size="sm"
                                onClick={() => setShowAddForm(!showAddForm)}
                                className="bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 shadow-lg"
                            >
                                <Plus className="w-4 h-4 mr-1" />
                                Add Punch
                            </Button>
                        )}
                        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-2 rounded-full hover:bg-gray-100 transition-colors">
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                <div className="space-y-3 mb-6">
                    {punches.map((punch, index) => (
                        <div key={index} className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 bg-gradient-to-r from-gray-50 to-gray-100 rounded-xl gap-3 border border-gray-200 hover:shadow-md transition-all duration-200">
                            <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                    <div className={`w-2 h-2 rounded-full ${punch.type === 'IN' ? 'bg-green-500' : 'bg-red-500'}`}></div>
                                    <span className={`font-semibold text-base ${punch.type === 'IN' ? 'text-green-700' : 'text-red-700'}`}>
                                        {punch.type}: {punch.time}
                                    </span>
                                </div>
                                <span className="text-xs text-gray-500 bg-white px-2 py-1 rounded-full">
                                    Punch #{index + 1}
                                </span>
                            </div>
                            <Button
                                size="sm"
                                variant="outline"
                                className="hover:bg-blue-50 hover:border-blue-300 transition-colors"
                                onClick={() => {
                                    onEdit(index);
                                    // Convert 12-hour format to 24-hour format for input
                                    const convertTo24Hour = (time12h) => {
                                        const [time, modifier] = time12h.split(' ');
                                        let [hours, minutes] = time.split(':');
                                        if (hours === '12') hours = '00';
                                        if (modifier === 'PM') hours = parseInt(hours, 10) + 12;
                                        return `${String(hours).padStart(2, '0')}:${minutes}`;
                                    };

                                    setEditData({
                                        time: convertTo24Hour(punch.time),
                                        reason: ''
                                    });
                                }}
                            >
                                <Edit className="w-4 h-4 mr-1" />
                                Edit
                            </Button>
                        </div>
                    ))}
                </div>

                {editingPunch !== null && (
                    <div className="border-t border-gray-200 pt-6 bg-gradient-to-r from-blue-50 to-indigo-50 -mx-6 -mb-6 px-6 pb-6 rounded-b-2xl">
                        <h4 className="font-semibold mb-4 text-gray-800 flex items-center">
                            <div className="w-2 h-2 bg-blue-500 rounded-full mr-2"></div>
                            Edit {punches[editingPunch]?.type} Punch #{editingPunch + 1}
                        </h4>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-semibold mb-2 text-gray-700">
                                    {punches[editingPunch]?.type} Time
                                </label>
                                <Input
                                    type="time"
                                    value={editData.time}
                                    onChange={(e) => setEditData(prev => ({ ...prev, time: e.target.value }))}
                                    className="w-full border-gray-300 focus:border-blue-500 focus:ring-blue-500 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-semibold mb-2 text-gray-700">Reason for Edit</label>
                                <Textarea
                                    placeholder="Please provide reason for punch time correction..."
                                    value={editData.reason}
                                    onChange={(e) => setEditData(prev => ({ ...prev, reason: e.target.value }))}
                                    rows={3}
                                    className="border-gray-300 focus:border-blue-500 focus:ring-blue-500 rounded-lg"
                                />
                            </div>
                            <div className="flex flex-col sm:flex-row gap-3">
                                <Button onClick={handleSubmit} className="flex-1 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 shadow-lg">
                                    Submit for Approval
                                </Button>
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        onEdit(null);
                                        setEditData({ time: '', reason: '' });
                                    }}
                                    className="sm:w-auto hover:bg-gray-50"
                                >
                                    Cancel
                                </Button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Add Punch Form */}
                {showAddForm && (
                    <div className="border-t border-gray-200 pt-6 mt-4 bg-gradient-to-r from-green-50 to-emerald-50 -mx-6 -mb-6 px-6 pb-6 rounded-b-2xl">
                        <h4 className="font-semibold mb-4 text-gray-800 flex items-center">
                            <div className="w-2 h-2 bg-green-500 rounded-full mr-2"></div>
                            Add New Punch
                        </h4>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-semibold mb-2 text-gray-700">Punch Time</label>
                                <Input
                                    type="time"
                                    value={addData.time}
                                    onChange={(e) => setAddData(prev => ({ ...prev, time: e.target.value }))}
                                    className="w-full border-gray-300 focus:border-green-500 focus:ring-green-500 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-semibold mb-2 text-gray-700">Reason for Adding Punch</label>
                                <Textarea
                                    placeholder="Please provide reason for adding this punch..."
                                    value={addData.reason}
                                    onChange={(e) => setAddData(prev => ({ ...prev, reason: e.target.value }))}
                                    rows={3}
                                    className="border-gray-300 focus:border-green-500 focus:ring-green-500 rounded-lg"
                                />
                            </div>
                            <div className="flex flex-col sm:flex-row gap-3">
                                <Button onClick={handleAddSubmit} className="flex-1 bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 shadow-lg">
                                    Submit Punch Request
                                </Button>
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        setShowAddForm(false);
                                        setAddData({ time: '', reason: '' });
                                    }}
                                    className="sm:w-auto hover:bg-gray-50"
                                >
                                    Cancel
                                </Button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

const DayCell = ({ day, date, isCurrentMonth, isToday, employeeData, year, month, onPunchClick }) => {
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayData = employeeData[dateKey];
    const dateStr = `${day}`;

    let cellClasses = "relative flex flex-col h-28 sm:h-36 md:h-40 lg:h-44 border border-gray-100 p-2 sm:p-3 transition-all duration-300 hover:shadow-md hover:border-blue-200 group";
    
    if (!isCurrentMonth) {
        cellClasses += " bg-gray-50/50 text-gray-400";
    } else {
        cellClasses += " bg-white";
    }

    if (dayData?.status === 'holiday') cellClasses += ' bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200';
    if (dayData?.status === 'leave') cellClasses += ' bg-gradient-to-br from-amber-50 to-yellow-100 border-amber-200';
    if (dayData?.status === 'off') cellClasses += ' bg-gradient-to-br from-gray-50 to-gray-100 border-gray-200';

    return (
        <div className={cellClasses}>
            <div className={`absolute top-2 left-2 sm:top-3 sm:left-3 text-sm sm:text-base font-semibold transition-all duration-200 ${
                isToday 
                    ? 'bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-full w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center text-sm shadow-lg ring-2 ring-blue-200 animate-pulse' 
                    : isCurrentMonth 
                        ? 'text-gray-800 group-hover:text-blue-600' 
                        : 'text-gray-400'
            }`}>
                {dateStr}
            </div>

            {/* Show if there's any data for this day */}
            {isCurrentMonth && Object.keys(employeeData).length > 0 && !dayData && (
                <div className="mt-10 text-xs text-gray-400">
                    <div className="p-2 bg-gray-50 text-[10px] rounded-lg border border-dashed border-gray-200 text-center">
                        No data
                    </div>
                </div>
            )}

            {isCurrentMonth && dayData && (
                <div className="mt-8 sm:mt-10 md:mt-12 text-xs space-y-1.5 overflow-y-auto scrollbar-hide" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                    {/* Show holiday info first if present */}
                    {dayData.status === 'holiday' && (
                        <div className="p-2 rounded-lg text-white text-[10px] bg-gradient-to-r from-purple-500 to-purple-600 shadow-sm border border-purple-400">
                            🎉 {dayData.statusText}
                        </div>
                    )}

                    {/* Show off day info if present */}
                    {dayData.status === 'off' && (
                        <div className="p-2 rounded-lg text-white text-[10px] bg-gradient-to-r from-gray-500 to-gray-600 shadow-sm">
                            📅 {dayData.statusText}
                        </div>
                    )}

                    {/* Show leave info if present */}
                    {dayData.status === 'leave' && (
                        <div className={`p-2 rounded-lg text-white text-[10px] shadow-sm ${
                            dayData.approved ? 'bg-gradient-to-r from-green-500 to-green-600 border border-green-400' :
                            dayData.rejected ? 'bg-gradient-to-r from-red-500 to-red-600 border border-red-400' :
                                'bg-gradient-to-r from-amber-500 to-yellow-600 border border-amber-400'
                        }`}>
                            {dayData.statusText}
                        </div>
                    )}

                    {/* Show grouped punches - clickable for editing */}
                    {dayData.punches?.map((punch, index) => (
                        <div
                            key={index}
                            className={`p-2 rounded-lg text-white text-[10px] cursor-pointer hover:scale-105 transition-all duration-200 shadow-sm ${
                                punch.flagged 
                                    ? 'bg-gradient-to-r from-red-500 to-red-600 border border-red-400 hover:from-red-600 hover:to-red-700' 
                                    : 'bg-gradient-to-r from-blue-500 to-blue-600 border border-blue-400 hover:from-blue-600 hover:to-blue-700'
                            }`}
                            onClick={(e) => {
                                e.stopPropagation();
                                onPunchClick && onPunchClick(dateKey, dayData.individualPunches || []);
                            }}
                            title="Click to edit punch times"
                        >
                            {punch.in} - {punch.out}
                        </div>
                    ))}

                    {/* Show birthdays and anniversaries */}
                    {dayData.birthdays?.map((event, index) => (
                        <div key={index} className={`p-2 rounded-lg text-white text-[10px] shadow-sm ${
                            event.type === 'anniversary' 
                                ? 'bg-gradient-to-r from-rose-500 to-pink-600 border border-rose-400' 
                                : 'bg-gradient-to-r from-pink-500 to-pink-600 border border-pink-400'
                        }`}>
                            {event.type === 'anniversary' ? '💕' : '🎂'} {event.name}
                        </div>
                    ))}

                    {/* Show debug info if no punches and no leave/holiday/off */}
                    {(!dayData.punches || dayData.punches.length === 0) && dayData.status !== 'leave' && dayData.status !== 'holiday' && dayData.status !== 'off' && !dayData.birthdays && (
                        <div className="p-2 bg-gray-100 text-gray-600 text-[10px] rounded-lg border border-dashed border-gray-300 text-center">
                            No punches
                        </div>
                    )}

                    {dayData.summary && (
                        <>
                            <div className="border-t border-gray-200 my-2"></div>
                            <div className="bg-gray-50 rounded-lg p-2 border border-gray-200">
                                <div className="grid grid-cols-3 gap-1 text-center text-[9px] sm:text-[10px] text-gray-700">
                                    <div className="bg-white rounded-md p-1.5 border border-gray-100">
                                        <p className="hidden sm:block font-medium">Punches</p>
                                        <p className="sm:hidden font-medium">P</p>
                                        <p className="font-bold text-blue-600">{dayData.summary.punches}</p>
                                    </div>
                                    <div className="bg-white rounded-md p-1.5 border border-gray-100">
                                        <p className="hidden sm:block font-medium">Breaks</p>
                                        <p className="sm:hidden font-medium">B</p>
                                        <p className="font-bold text-orange-600 text-[8px] sm:text-[10px]">{dayData.summary.breaks}</p>
                                    </div>
                                    <div className="bg-white rounded-md p-1.5 border border-gray-100">
                                        <p className="hidden sm:block font-medium">Worked</p>
                                        <p className="sm:hidden font-medium">W</p>
                                        <p className="font-bold text-green-600 text-[8px] sm:text-[10px]">{dayData.summary.worked}</p>
                                    </div>
                                </div>
                            </div>
                        </>
                    )}

                    {dayData.status && (
                        <div className="pt-2">
                            {dayData.status === 'leave' && (
                                <div className={`p-2 border rounded-md ${dayData.approved ? 'bg-green-100 border-green-300 text-green-800' :
                                    dayData.rejected ? 'bg-red-100 border-red-300 text-red-800' :
                                        'bg-yellow-100 border-yellow-300 text-yellow-800'
                                    }`}>
                                    <p className="font-semibold text-xs">{dayData.statusText}</p>
                                </div>
                            )}
                            {dayData.status === 'holiday' && (
                                <div className="p-1 bg-purple-100 border border-purple-300 rounded-md text-purple-800 font-semibold text-[10px]">
                                    <p>🎉 Holiday</p>
                                    <p className="text-[9px] text-purple-600">{dayData.statusText}</p>
                                </div>
                            )}

                        </div>
                    )}

                    {dayData.footer && (
                        <div className="absolute bottom-1 left-2 right-2 text-center bg-gray-700 text-white text-[9px] p-1 rounded-sm">
                            {dayData.footer}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};


const CalendarGrid = ({ year, month, employeeData, onPunchClick }) => {
    const daysInMonth = getDaysInMonth(year, month);
    const firstDay = getFirstDayOfMonth(year, month);
    const daysInPrevMonth = getDaysInMonth(year, month - 1);

    const today = new Date();
    const isCurrentMonthView = today.getFullYear() === year && today.getMonth() === month;

    const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

    const calendarDays = [];
    // Previous month's days
    for (let i = 0; i < firstDay; i++) {
        calendarDays.push({ day: daysInPrevMonth - firstDay + i + 1, isCurrent: false });
    }
    // Current month's days
    for (let i = 1; i <= daysInMonth; i++) {
        calendarDays.push({ day: i, isCurrent: true, isToday: isCurrentMonthView && i === today.getDate() });
    }
    // Next month's days
    const remainingCells = 42 - calendarDays.length; // 6 weeks * 7 days
    for (let i = 1; i <= remainingCells; i++) {
        calendarDays.push({ day: i, isCurrent: false });
    }

    return (
        <div className="bg-white border border-gray-200 rounded-xl shadow-lg mt-6 overflow-hidden">
            <div className="grid grid-cols-7 bg-gradient-to-r from-gray-50 to-gray-100">
                {days.map(day => (
                    <div key={day} className="text-center text-sm sm:text-base font-bold text-gray-700 py-3 sm:py-4 border-r border-gray-200 last:border-r-0 bg-gradient-to-b from-white to-gray-50">
                        <span className="hidden sm:inline">{day}</span>
                        <span className="sm:hidden">{day.slice(0, 1)}</span>
                    </div>
                ))}
            </div>
            <div className="grid grid-cols-7">
                {calendarDays.map((d, index) => {
                    // Create the full date string here
                    const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
                    return (
                        <DayCell
                            key={index}
                            day={d.day}
                            // Pass the newly created date string as a prop
                            date={date}
                            isCurrentMonth={d.isCurrent}
                            isToday={d.isToday}
                            employeeData={employeeData}
                            year={year}
                            month={month}
                            onPunchClick={onPunchClick}
                        />
                    );
                })}
            </div>
        </div>
    );
};

export default function App() {
    const [currentDate, setCurrentDate] = useState(new Date()); // Current month
    const [employees, setEmployees] = useState([]);
    const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
    const [employeeData, setEmployeeData] = useState({});
    const [monthlyStats, setMonthlyStats] = useState({
        totalWorkDays: 0,
        presentDays: 0,
        totalHours: '0:00',
        expectedHours: '0:00',
        contractDates: 'N/A',
        overtime: {
            eligible: '00:00',
            applied: '00:00',
            approved: '00:00',
            rejected: '00:00'
        },
        leaves: []
    });
    const [showPunchModal, setShowPunchModal] = useState(false);
    const [selectedDate, setSelectedDate] = useState('');
    const [dayPunches, setDayPunches] = useState([]);
    const [editingPunch, setEditingPunch] = useState(null);
    const [showAddPunchModal, setShowAddPunchModal] = useState(false);
    const [addPunchData, setAddPunchData] = useState({ date: '', time: '', reason: '' });


    const { isAdmin, isHRManager, user } = useAuth();
    const { selectedBranch } = useBranch();
    const canManage = isAdmin || isHRManager;

    const handlePrevMonth = () => {
        setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
    };

    const handleNextMonth = () => {
        setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
    };

    const handleToday = () => {
        setCurrentDate(new Date());
    };

    const handlePunchClick = (date, individualPunches) => {
        setSelectedDate(date);
        setDayPunches(individualPunches || []);
        setShowPunchModal(true);
    };

    const handleAddPunchRequest = async (date, time, reason) => {
        try {
            // Convert 24-hour format to 12-hour for storage
            const convertTo12Hour = (time24) => {
                if (!time24) return '00:00';
                const [hours, minutes] = time24.split(':');
                const hour12 = hours % 12 || 12;
                const ampm = hours >= 12 ? 'PM' : 'AM';
                return `${hour12}:${minutes} ${ampm}`;
            };

            const requestedTime = convertTo12Hour(time);

            // Create a punch add request (using same table with null punch_record_id)
            const insertData = {
                employee_id: selectedEmployeeId,
                punch_record_id: null, // null for add requests
                date: date,
                original_time: null, // null for add requests
                requested_time: requestedTime,
                reason: `ADD PUNCH REQUEST: ${reason}`,
                status: 'pending',
                created_by: user?.id
            };

            const { error } = await supabase
                .from('punch_edit_requests')
                .insert(insertData);

            if (error) throw error;

            alert('Punch add request submitted for approval!');
            setShowPunchModal(false);
        } catch (error) {
            console.error('Error submitting punch add request:', error);
            alert('Failed to submit punch add request: ' + error.message);
        }
    };

    const handleEditPunch = (punchIndex) => {
        setEditingPunch(punchIndex);
    };

    const submitPunchEdit = async (punchIndex, newTime, reason) => {
        try {
            // Convert 24-hour format back to 12-hour for storage
            const convertTo12Hour = (time24) => {
                if (!time24) return '00:00';
                const [hours, minutes] = time24.split(':');
                const hour12 = hours % 12 || 12;
                const ampm = hours >= 12 ? 'PM' : 'AM';
                return `${hour12}:${minutes} ${ampm}`;
            };

            // Get the individual punch being edited
            const punchBeingEdited = dayPunches[punchIndex];

            if (!punchBeingEdited || !punchBeingEdited.id) {
                console.error('Punch being edited:', punchBeingEdited);
                console.error('All day punches:', dayPunches);
                alert('Error: Punch record ID not found. Please refresh and try again.');
                return;
            }

            const requestedTime = convertTo12Hour(newTime);

            const insertData = {
                employee_id: selectedEmployeeId,
                punch_record_id: punchBeingEdited.id,
                date: selectedDate,
                original_time: punchBeingEdited.time,
                requested_time: requestedTime,
                reason: reason,
                status: 'pending'
            };

            const { data, error } = await supabase
                .from('punch_edit_requests')
                .insert(insertData);

            if (error) {
                console.error('Database error:', error);
                throw error;
            }
            alert('Punch edit request submitted for approval!');
            setShowPunchModal(false);
            setEditingPunch(null);
        } catch (error) {
            console.error('Error submitting punch edit:', error);
            alert('Failed to submit punch edit request: ' + error.message);
        }
    };

    useEffect(() => {
        fetchEmployees();
    }, [selectedBranch?.id]);

    useEffect(() => {
        if (selectedEmployeeId) {
            fetchEmployeeCalendarData(selectedEmployeeId);
        } else if (employees.length === 1) {
            // Auto-select if only one employee (for regular users)
            setSelectedEmployeeId(employees[0].id);
        }
    }, [selectedEmployeeId, currentDate, employees]);

    const fetchEmployees = async () => {
        try {
            if (!canManage) {
                // For employees, get their own data
                const { data: empData } = await supabase
                    .from('employees')
                    .select('id, employee_code, user_id')
                    .eq('user_id', user?.id)
                    .single();

                if (empData) {
                    const { data: profileData } = await supabase
                        .from('user_profiles')
                        .select('first_name, last_name, biometric_code')
                        .eq('id', empData.user_id)
                        .single();

                    const employee = {
                        id: empData.id,
                        label: `${profileData?.first_name || ''} ${profileData?.last_name || ''} (${profileData?.biometric_code || 'N/A'})`.trim()
                    };
                    setEmployees([employee]);
                    setSelectedEmployeeId(empData.id);
                }
                return;
            }

            // For HR/Admin, get all employees
            const { data: employeeData } = await supabase
                .from('employees')
                .select('id, employee_code, user_id')
                .eq('is_active', true)
                .eq('is_deleted', false)
                .order('employee_code');

            if (employeeData) {
                const userIds = employeeData.map(emp => emp.user_id);
                let profilesQuery = supabase
                    .from('user_profiles')
                    .select('id, first_name, last_name, biometric_code')
                    .in('id', userIds);
                
                if (selectedBranch && selectedBranch.id !== 'all') {
                    profilesQuery = profilesQuery.eq('branch_id', selectedBranch.id);
                }
                
                const { data: profileData } = await profilesQuery;

                // Filter employees to only include those with branch-filtered profiles
                const filteredEmployees = employeeData.filter(emp => 
                    profileData?.some(p => p.id === emp.user_id)
                );

                const employeeList = filteredEmployees.map(emp => {
                    const profile = profileData?.find(p => p.id === emp.user_id);
                    return {
                        id: emp.id,
                        label: `${profile?.first_name || ''} ${profile?.last_name || ''} (${profile?.biometric_code || 'N/A'})`.trim()
                    };
                });
                setEmployees(employeeList);
            }
        } catch (error) {
            console.error('Error fetching employees:', error);
        }
    };

    const calculateMonthlyStats = (punchData: EmployeeCalendarData, shiftData, contractData, contractLeaves, year, month) => {
        let presentDays = 0;
        let totalWorkDays = 0;
        let totalMinutes = 0;
        let expectedMinutes = 0;

        if (shiftData) {
            const workWeek = shiftData.work_weeks;
            const shift = shiftData.shifts;

            // Calculate expected daily hours
            const startTime = new Date(`2000-01-01T${shift.start_time}`);
            const endTime = new Date(`2000-01-01T${shift.end_time}`);

            // FIX: Use .getTime() for the calculation
            const dailyMinutes = (endTime.getTime() - startTime.getTime()) / (1000 * 60);

            // Count total working days in month based on work week
            const daysInMonth = new Date(year, month, 0).getDate();
            const workDays = [workWeek.sunday, workWeek.monday, workWeek.tuesday, workWeek.wednesday, workWeek.thursday, workWeek.friday, workWeek.saturday];

            for (let day = 1; day <= daysInMonth; day++) {
                const date = new Date(year, month - 1, day);
                const dayOfWeek = date.getDay();
                if (workDays[dayOfWeek]) {
                    totalWorkDays++;
                    expectedMinutes += dailyMinutes;
                }
            }
        }

        // Calculate actual worked hours, present days, and overtime from punch data
        let eligibleOvertimeMinutes = 0;

        // FIX: Use .getTime() for the calculation here as well
        const dailyExpectedMinutes = shiftData ? (new Date(`2000-01-01T${shiftData.shifts.end_time}`).getTime() - new Date(`2000-01-01T${shiftData.shifts.start_time}`).getTime()) / (1000 * 60) : 480;

        // NO MORE ERROR HERE!
        // Because we typed `punchData`, `Object.values` now returns `DayData[]`,
        // so TypeScript knows `dayData` has a `summary` property.
        Object.values(punchData).forEach(dayData => {
            // We add a check to make sure summary exists, which is good practice.
            if (dayData.summary && dayData.summary.worked !== '00:00') {
                presentDays++;
                const [hours, minutes] = dayData.summary.worked.split(':').map(Number);
                const dayMinutes = (hours * 60) + minutes;
                totalMinutes += dayMinutes;

                if (dayMinutes > dailyExpectedMinutes) {
                    eligibleOvertimeMinutes += (dayMinutes - dailyExpectedMinutes);
                }
            }
        });


        const formatTime = (minutes) => {
            const hours = Math.floor(minutes / 60);
            const mins = minutes % 60;
            return `${hours}:${String(mins).padStart(2, '0')}`;
        };

        // Format contract dates
        let contractDates = 'N/A';
        if (contractData) {
            const startDate = new Date(contractData.start_date).toLocaleDateString('en-GB');
            const endDate = contractData.end_date ? new Date(contractData.end_date).toLocaleDateString('en-GB') : 'Ongoing';
            contractDates = `${startDate} - ${endDate}`;
        }

        return {
            totalWorkDays,
            presentDays,
            totalHours: formatTime(totalMinutes),
            expectedHours: formatTime(expectedMinutes),
            contractDates,
            overtime: {
                eligible: formatTime(eligibleOvertimeMinutes),
                applied: '00:00', // TODO: Fetch from overtime requests table
                approved: '00:00', // TODO: Fetch from approved overtime
                rejected: '00:00'  // TODO: Fetch from rejected overtime
            },
            leaves: contractLeaves
        };
    };

    const processPunchRecords = (punchRecords) => {
        // Map of YYYY-MM-DD -> records with IDs
        const dailyTimes = {};
        if (!punchRecords || punchRecords.length === 0) return {};

        // Group raw punch records by date (keep full record with ID)
        punchRecords.forEach((record) => {
            const dateKey = record.punch_time.split('T')[0];
            if (!dailyTimes[dateKey]) dailyTimes[dateKey] = [];
            // Parse as UTC to avoid timezone conversion
            const utcTime = new Date(record.punch_time);
            dailyTimes[dateKey].push({
                id: record.id,
                punch_time: utcTime,
                original_record: record
            });
        });

        const dailyData = {};
        // Convert each day's punches into alternating Work/Break segments
        Object.keys(dailyTimes).forEach((date) => {
            const records = dailyTimes[date].sort((a, b) => a.punch_time.getTime() - b.punch_time.getTime());
            const segments = [];
            const individualPunches = [];
            let totalWorkedMin = 0;
            let totalBreakMin = 0;
            let breakCount = 0;

            // Create individual punch records with IDs
            records.forEach((record, index) => {
                const timeStr = record.punch_time.toLocaleTimeString('en-US', { hour12: true, hour: 'numeric', minute: '2-digit' });
                individualPunches.push({
                    id: record.id,
                    time: timeStr,
                    type: index % 2 === 0 ? 'IN' : 'OUT',
                    index: index,
                    punch_time: record.punch_time
                });
            });

            // Create paired segments for summary
            for (let i = 0; i < records.length - 1; i++) {
                const start = records[i].punch_time;
                const end = records[i + 1].punch_time;
                const minutes = Math.max(0, (end.getTime() - start.getTime()) / (1000 * 60));
                const startStr = start.toLocaleTimeString('en-US', { hour12: true, hour: 'numeric', minute: '2-digit' });
                const endStr = end.toLocaleTimeString('en-US', { hour12: true, hour: 'numeric', minute: '2-digit' });

                // Even index => Work (IN->OUT), Odd index => Break (OUT->IN)
                if (i % 2 === 0) {
                    totalWorkedMin += minutes;
                    segments.push({ in: startStr, out: endStr, flagged: false }); // blue
                } else {
                    totalBreakMin += minutes;
                    breakCount += 1;
                    segments.push({ in: startStr, out: endStr, flagged: true }); // red
                }
            }

            // Handle trailing unmatched IN punch (no OUT yet)
            if (records.length % 2 === 1) {
                const last = records[records.length - 1].punch_time;
                const lastStr = last.toLocaleTimeString('en-US', { hour12: true, hour: 'numeric', minute: '2-digit' });
                segments.push({ in: lastStr, out: 'Active', flagged: true });
            }

            const workedHours = Math.floor(totalWorkedMin / 60);
            const workedMinutes = Math.floor(totalWorkedMin % 60);
            const breakHours = Math.floor(totalBreakMin / 60);
            const breakMinutes = Math.floor(totalBreakMin % 60);

            dailyData[date] = {
                punches: segments,
                individualPunches: individualPunches,
                summary: {
                    punches: records.length,
                    breaks: `${String(breakHours).padStart(2, '0')}:${String(breakMinutes).padStart(2, '0')} (${breakCount})`,
                    worked: `${String(workedHours).padStart(2, '0')}:${String(workedMinutes).padStart(2, '0')}`,
                },
            };
        });

        return dailyData;
    };

    const fetchEmployeeCalendarData = async (employeeId) => {
        try {
            const year = currentDate.getFullYear();
            const month = currentDate.getMonth() + 1;
            const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
            const daysInCurrentMonth = new Date(year, month, 0).getDate();
            const endDate = `${year}-${String(month).padStart(2, '0')}-${String(daysInCurrentMonth).padStart(2, '0')}`;

            // Get employee's biometric_code from user_profiles
            const { data: empData, error: empError } = await supabase
                .from('employees')
                .select('user_id')
                .eq('id', employeeId)
                .single();

            if (!empData) return;

            const { data: profileData, error: profileError } = await supabase
                .from('user_profiles')
                .select('biometric_code')
                .eq('id', empData.user_id)
                .single();

            let punchRecords = [];
            let punchData = {};

            if (profileData?.biometric_code) {
                // Query punch_records for this enroll_number within current month window
                const enrollNumber = parseInt(profileData.biometric_code);

                let { data, error: punchError } = await supabase
                    .from('punch_records')
                    .select('id, punch_time, enroll_number')
                    .eq('enroll_number', enrollNumber)
                    .gte('punch_time', `${startDate}T00:00:00`)
                    .lte('punch_time', `${endDate}T23:59:59`)
                    .order('punch_time');

                punchRecords = data || [];

                // If enroll_number field doesn't exist, try with employee_id
                if (punchError && punchError.message?.includes('enroll_number')) {
                    const result = await supabase
                        .from('punch_records')
                        .select('*')
                        .eq('employee_id', employeeId)
                        .gte('punch_time', `${startDate}T00:00:00`)
                        .lte('punch_time', `${endDate}T23:59:59`)
                        .order('punch_time');
                    punchRecords = result.data || [];
                }

                // Process punch records into calendar format
                punchData = punchRecords.length > 0 ? processPunchRecords(punchRecords) : {};
            }




            // Fetch leave requests
            let leavesData = [];
            let leaveTypesData = [];

            try {
                const { data, error } = await supabase
                    .from('leave_requests')
                    .select('*')
                    .eq('employee_id', employeeId)
                    .or(`start_date.lte.${endDate},end_date.gte.${startDate}`)
                    .limit(50);



                if (data && data.length > 0) {
                    leavesData = data.map(leave => ({
                        id: leave.id,
                        start_date: leave.start_date,
                        end_date: leave.end_date,
                        days_requested: leave.days_requested || leave.days || leave.duration || 1,
                        status: leave.status || 'pending',
                        leave_type_id: leave.leave_type_id
                    }));

                    const leaveTypeIds = leavesData.map(leave => leave.leave_type_id).filter(Boolean);
                    if (leaveTypeIds.length > 0) {
                        const { data: types } = await supabase.from('leave_types').select('id, name').in('id', leaveTypeIds);
                        leaveTypesData = types || [];
                    }
                }
            } catch (error) {
                console.log('Error fetching leave data:', error);
            }

            // Fetch employee shift data for calculations
            const { data: shiftData } = await supabase
                .from('employee_shifts')
                .select(`
                    shifts!inner(start_time, end_time),
                    work_weeks!inner(monday, tuesday, wednesday, thursday, friday, saturday, sunday)
                `)
                .eq('employee_id', employeeId)
                .eq('is_active', true)
                .single<EmployeeShiftData>();

            // Fetch active contract dates
            const { data: contractData } = await supabase
                .from('contracts')
                .select('id, start_date, end_date')
                .eq('employee_id', employeeId)
                .eq('status', 'active')
                .eq('is_active', true)
                .single();

            // Fetch contract leaves (allocated leave types)
            let contractLeaves = [];
            if (contractData) {
                const { data: leavesData } = await supabase
                    .from('contract_leaves')
                    .select(`
                        days_allowed,
                        leave_types!inner(name, code)
                    `)
                    .eq('contract_id', contractData.id)
                    .eq('is_active', true);
                contractLeaves = leavesData || [];
            }

            // Fetch holidays based on employee's contract
            let holidaysData = [];
            if (contractData) {
                // First get holiday_master_ids from contract_holidays
                const { data: contractHolidays } = await supabase
                    .from('contract_holidays')
                    .select('holiday_master_id')
                    .eq('contract_id', contractData.id)
                    .eq('is_active', true);
                
                if (contractHolidays?.length > 0) {
                    const holidayMasterIds = contractHolidays.map(ch => ch.holiday_master_id);
                    
                    // Then fetch holidays for current year using those holiday_master_ids
                    const { data } = await supabase
                        .from('holidays')
                        .select(`
                            id, name, start_date, end_date, type,
                            holiday_masters(name, type, description)
                        `)
                        .in('holiday_master_id', holidayMasterIds)
                        .eq('year', year)
                        .eq('is_active', true)
                        .eq('is_deleted', false)
                        .gte('start_date', startDate)
                        .lte('end_date', endDate);
                    
                    holidaysData = data || [];
                }
            }

            // Calculate monthly stats
            const stats = calculateMonthlyStats(punchData, shiftData, contractData, contractLeaves, year, month);
            setMonthlyStats(stats);

            // Use processed punch data
            const calendarData = punchData;
            // console.log('8. About to set calendar data:', calendarData);

            // Add holidays from new structure
            // console.log('Adding holidays:', holidaysData?.length || 0);
            holidaysData?.forEach(holiday => {
                if (holiday && holiday.start_date) {
                    // Handle multi-day holidays
                    const startDate = new Date(holiday.start_date);
                    const endDate = new Date(holiday.end_date ?? holiday.start_date);

                    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                        const dateKey = d.toISOString().split('T')[0];

                        calendarData[dateKey] = {
                            ...calendarData[dateKey],
                            status: 'holiday',
                            statusText: holiday.holiday_masters?.[0]?.name || holiday.name,
                            type: holiday.type
                        };
                        // console.log('Added holiday for date:', dateKey, holiday.name);
                    }
                }
            });

            // Add off days based on employee shift and work week
            if (shiftData?.work_weeks && shiftData.work_weeks.length > 0) {
                // FIX: Get the first object from the array
                const workWeek = shiftData.work_weeks[0];
                const daysInMonth = new Date(year, month, 0).getDate();

                // This console log will now work correctly
                // console.log('Adding off days based on work week:', workWeek);
                // console.log('Work week breakdown:', {
                //     sunday: workWeek.sunday,
                //     monday: workWeek.monday,
                //     tuesday: workWeek.tuesday,
                //     wednesday: workWeek.wednesday,
                //     thursday: workWeek.thursday,
                //     friday: workWeek.friday,
                //     saturday: workWeek.saturday
                // });

                for (let day = 1; day <= daysInMonth; day++) {
                    const date = new Date(year, month - 1, day);
                    const dayOfWeek = date.getDay();
                    const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

                    if (calendarData[dateKey]?.status) continue;

                    const workDays = [
                        workWeek.sunday,
                        workWeek.monday,
                        workWeek.tuesday,
                        workWeek.wednesday,
                        workWeek.thursday,
                        workWeek.friday,
                        workWeek.saturday
                    ];

                    const isWorkingDay = workDays[dayOfWeek];

                    if (!isWorkingDay) {
                        calendarData[dateKey] = {
                            status: 'off',
                            statusText: 'Off Day'
                        };
                        // console.log('Added off day for:', dateKey);
                    }
                }
            }


            // Add leaves
            leavesData?.forEach(leave => {
                const leaveType = leaveTypesData?.find(lt => lt.id === leave.leave_type_id);
                const startDate = new Date(leave.start_date);
                const endDate = new Date(leave.end_date);

                for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                    const dateKey = d.toISOString().split('T')[0];
                    calendarData[dateKey] = {
                        ...calendarData[dateKey],
                        status: 'leave',
                        statusText: `${leaveType?.name || 'Leave'} - ${leave.status}`,
                        approved: leave.status === 'approved',
                        pending: leave.status === 'pending',
                        rejected: leave.status === 'rejected'
                    };
                }
            });

            // Fetch all user profiles with birthdays and anniversaries
            const { data: profilesWithBirthdays, error: birthdayProfileError } = await supabase
                .from('user_profiles')
                .select('id, first_name, last_name, date_of_birth, marriage_anniversary_date')
                .or('date_of_birth.not.is.null,marriage_anniversary_date.not.is.null');

            // console.log('Profiles with birthdays:', profilesWithBirthdays);
            // console.log('Profile fetch error:', birthdayProfileError);

            // Get corresponding employees
            if (profilesWithBirthdays && profilesWithBirthdays.length > 0) {
                const userIds = profilesWithBirthdays.map(profile => profile.id);
                const { data: employeesData, error: empError } = await supabase
                    .from('employees')
                    .select('id, employee_code, user_id')
                    .in('user_id', userIds)
                    .eq('is_active', true)
                    .eq('is_deleted', false);

                // console.log('Employees data:', employeesData);
                // console.log('Employee fetch error:', empError);

                // Add birthdays and anniversaries to calendar
                profilesWithBirthdays?.forEach(profile => {
                    const employee = employeesData?.find(emp => emp.user_id === profile.id);
                    if (employee) {
                        // Process birthday
                        if (profile.date_of_birth) {
                            const birthDate = new Date(profile.date_of_birth);
                            const birthMonth = birthDate.getMonth() + 1;
                            const birthDay = birthDate.getDate();

                            if (birthMonth === month) {
                                const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(birthDay).padStart(2, '0')}`;

                                if (!calendarData[dateKey]) {
                                    calendarData[dateKey] = { punches: [], individualPunches: [], summary: { punches: 0, breaks: '00:00', worked: '00:00' } };
                                }

                                if (!calendarData[dateKey].birthdays) {
                                    calendarData[dateKey].birthdays = [];
                                }

                                calendarData[dateKey].birthdays.push({
                                    name: `${profile.first_name} ${profile.last_name}`,
                                    employee_code: employee.employee_code,
                                    type: 'birthday'
                                });
                            }
                        }

                        // Process marriage anniversary
                        if (profile.marriage_anniversary_date) {
                            const anniversaryDate = new Date(profile.marriage_anniversary_date);
                            const anniversaryMonth = anniversaryDate.getMonth() + 1;
                            const anniversaryDay = anniversaryDate.getDate();

                            if (anniversaryMonth === month) {
                                const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(anniversaryDay).padStart(2, '0')}`;

                                if (!calendarData[dateKey]) {
                                    calendarData[dateKey] = { punches: [], individualPunches: [], summary: { punches: 0, breaks: '00:00', worked: '00:00' } };
                                }

                                if (!calendarData[dateKey].birthdays) {
                                    calendarData[dateKey].birthdays = [];
                                }

                                calendarData[dateKey].birthdays.push({
                                    name: `${profile.first_name} ${profile.last_name}`,
                                    employee_code: employee.employee_code,
                                    type: 'anniversary'
                                });
                            }
                        }
                    }
                });
            }

            // console.log('9. Final calendar data:', calendarData);
            // console.log('10. Setting employee data...');
            setEmployeeData(calendarData);
            // console.log('11. Employee data set complete');
            // console.log('=== FETCH END ===');
        } catch (error) {
            console.error('Error fetching employee calendar data:', error);
        }
    };

    const monthYearFormat = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'long' }).format(currentDate);

    return (
        <Layout>
            <div className="bg-gradient-to-br from-gray-50 via-blue-50/30 to-purple-50/30 min-h-screen p-2 sm:p-4 lg:p-6 font-sans">
                <div className="max-w-full mx-auto">
                    <style jsx>{`
                        .scrollbar-hide {
                            -ms-overflow-style: none;
                            scrollbar-width: none;
                        }
                        .scrollbar-hide::-webkit-scrollbar {
                            display: none;
                        }
                    `}</style>
                    {/* Header */}
                    <header className="mb-4 space-y-4">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                                <h1 className="text-2xl sm:text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent flex items-center">
                    <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-600 rounded-lg flex items-center justify-center mr-3 shadow-lg">
                        <CalendarIcon className="w-5 h-5 text-white" />
                    </div>
                    Calendar
                </h1>
                                {canManage && (
                                    <div className="w-full sm:w-64">
                                        <Select value={selectedEmployeeId} onValueChange={setSelectedEmployeeId}>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Select employee" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {employees.map((emp) => (
                                                    <SelectItem key={emp.id} value={emp.id}>
                                                        {emp.label}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                )}
                            </div>
                            <div className="flex items-center justify-between w-full sm:w-auto gap-3">
                                <button onClick={handlePrevMonth} className="p-2.5 rounded-xl hover:bg-blue-50 hover:border-blue-200 border border-gray-200 transition-all duration-200 shadow-sm hover:shadow-md">
                                    <ChevronLeft className="w-5 h-5 text-gray-600 hover:text-blue-600" />
                                </button>
                                <span className="text-lg sm:text-xl font-bold text-gray-800 min-w-[140px] sm:min-w-[160px] text-center bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                                    {monthYearFormat}
                                </span>
                                <button onClick={handleNextMonth} className="p-2.5 rounded-xl hover:bg-blue-50 hover:border-blue-200 border border-gray-200 transition-all duration-200 shadow-sm hover:shadow-md">
                                    <ChevronRight className="w-5 h-5 text-gray-600 hover:text-blue-600" />
                                </button>
                                <button onClick={handleToday} className="px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-500 to-blue-600 border border-blue-500 rounded-xl hover:from-blue-600 hover:to-blue-700 transition-all duration-200 shadow-sm hover:shadow-md">
                                    Today
                                </button>
                            </div>
                        </div>

                        {/* Legend - Mobile Responsive */}
                        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                            <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center">
                                <div className="w-2 h-2 bg-blue-500 rounded-full mr-2"></div>
                                Legend
                            </h3>
                            <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs sm:text-sm">
                                <LegendItem colorClass="bg-gradient-to-r from-blue-100 to-blue-200 border border-blue-300" label="Work" />
                                <LegendItem colorClass="bg-gradient-to-r from-green-100 to-green-200 border border-green-300" label="Approved" />
                                <LegendItem colorClass="bg-gradient-to-r from-yellow-100 to-amber-200 border border-yellow-300" label="Pending" />
                                <LegendItem colorClass="bg-gradient-to-r from-red-100 to-red-200 border border-red-300" label="Rejected" />
                                <LegendItem colorClass="bg-gradient-to-r from-purple-100 to-purple-200 border border-purple-300" label="Holiday" />
                                <LegendItem colorClass="bg-gradient-to-r from-gray-100 to-gray-200 border border-gray-300" label="Off" />
                                <LegendItem colorClass="bg-gradient-to-r from-pink-100 to-pink-200 border border-pink-300" icon={Cake} label="Birthday" />
                                <LegendItem colorClass="bg-gradient-to-r from-rose-100 to-rose-200 border border-rose-300" label="Anniversary" />
                            </div>
                        </div>
                    </header>

                    {/* Stats Section */}
                    <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-white/50 p-6 mb-6">
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="text-lg font-bold text-gray-800 flex items-center">
                                <div className="w-1 h-4 bg-gradient-to-b from-blue-500 to-purple-500 rounded-full mr-2"></div>
                                Monthly Overview
                            </h2>
                            <div className="text-xs text-blue-500 border border-grey-500 bg-white px-2 py-1 rounded-full shadow-sm">
                                {new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            {/* Work Days & Hours */}
                            <div className="bg-white p-3 rounded-xl  border border-gray-300  transition-all duration-200 group">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center">
                                        <div className="p-1.5 bg-blue-100 rounded-lg group-hover:bg-blue-200 transition-colors">
                                            <CalendarIcon className="w-4 h-4 text-blue-600" />
                                        </div>
                                        <h3 className="font-semibold text-sm text-gray-800 ml-2">Attendance</h3>
                                    </div>
                                    <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse"></div>
                                </div>
                                <div className="space-y-2">
                                    <div className="flex justify-between items-center p-1.5 bg-blue-50 rounded-lg">
                                        <span className="text-xs font-medium text-gray-700">Days</span>
                                        <span className="font-bold text-lg text-blue-600">{monthlyStats.presentDays}<span className="text-xs text-gray-400">/{monthlyStats.totalWorkDays}</span></span>
                                    </div>
                                    <div className="flex justify-between items-center p-1.5 bg-green-50 rounded-lg">
                                        <span className="text-xs font-medium text-gray-700">Hours</span>
                                        <div className="text-right">
                                            <span className="font-bold text-lg text-green-600">{monthlyStats.totalHours}</span>
                                            <div className="text-xs text-gray-500">of {monthlyStats.expectedHours}</div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Leaves */}
                            <div className="bg-white p-3 rounded-xl  border border-gray-300 transition-all duration-200 group">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center">
                                        <div className="p-1.5 bg-green-100 rounded-lg group-hover:bg-green-200 transition-colors">
                                            <CheckCircle className="w-4 h-4 text-green-600" />
                                        </div>
                                        <h3 className="font-semibold text-sm text-gray-800 ml-2">Leaves</h3>
                                    </div>
                                    <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></div>
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                    {monthlyStats.leaves.length > 0 ? (
                                        monthlyStats.leaves.slice(0, 4).map((leave, index) => (
                                            <div key={index} className="text-center p-2 bg-gradient-to-br from-green-50 to-emerald-50 rounded-lg border border-green-100">
                                                <div className="font-bold text-sm text-green-600">{leave.days_allowed}</div>
                                                <div className="text-xs text-gray-600">{leave.leave_types.code}</div>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="col-span-2 text-center text-xs text-gray-400 py-3 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                                            No leaves assigned
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* OT */}
                            <div className="bg-white p-3 rounded-xl  border border-gray-300  transition-all duration-200 group">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center">
                                        <div className="p-1.5 bg-orange-100 rounded-lg group-hover:bg-orange-200 transition-colors">
                                            <Clock className="w-4 h-4 text-orange-600" />
                                        </div>
                                        <h3 className="font-semibold text-sm text-gray-800 ml-2">Overtime</h3>
                                    </div>
                                    <div className="w-1.5 h-1.5 bg-orange-500 rounded-full animate-pulse"></div>
                                </div>
                                <div className="grid grid-cols-2 gap-1.5 text-center">
                                    <div className="p-2 bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg border border-blue-200">
                                        <div className="font-bold text-xs text-blue-600">{monthlyStats.overtime.eligible}</div>
                                        <div className="text-xs text-gray-600">Eligible</div>
                                    </div>
                                    <div className="p-2 bg-gradient-to-br from-gray-50 to-gray-100 rounded-lg border border-gray-200">
                                        <div className="font-bold text-xs text-gray-600">{monthlyStats.overtime.applied}</div>
                                        <div className="text-xs text-gray-600">Applied</div>
                                    </div>
                                    <div className="p-2 bg-gradient-to-br from-green-50 to-green-100 rounded-lg border border-green-200">
                                        <div className="font-bold text-xs text-green-600">{monthlyStats.overtime.approved}</div>
                                        <div className="text-xs text-gray-600">Approved</div>
                                    </div>
                                    <div className="p-2 bg-gradient-to-br from-red-50 to-red-100 rounded-lg border border-red-200">
                                        <div className="font-bold text-xs text-red-600">{monthlyStats.overtime.rejected}</div>
                                        <div className="text-xs text-gray-600">Rejected</div>
                                    </div>
                                </div>
                            </div>

                            {/* Contract & Salary */}
                            <div className="bg-white p-3 rounded-xl  border border-gray-300  transition-all duration-200 group">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center">
                                        <div className="p-1.5 bg-purple-100 rounded-lg group-hover:bg-purple-200 transition-colors">
                                            <FileText className="w-4 h-4 text-purple-600" />
                                        </div>
                                        <h3 className="font-semibold text-sm text-gray-800 ml-2">Contract</h3>
                                    </div>
                                    <div className="w-1.5 h-1.5 bg-purple-500 rounded-full animate-pulse"></div>
                                </div>
                                <div className="space-y-2">
                                    <div className="p-2 bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg border border-purple-200">
                                        <div className="text-xs text-gray-600 mb-1">Period</div>
                                        <div className="font-semibold text-xs text-purple-700 break-words">{monthlyStats.contractDates}</div>
                                    </div>
                                    <div className="p-2 bg-gradient-to-br from-gray-50 to-gray-100 rounded-lg border border-gray-200">
                                        <div className="text-xs text-gray-600 mb-1">Status</div>
                                        <div className="flex items-center">
                                            <div className="w-1.5 h-1.5 bg-green-500 rounded-full mr-1.5"></div>
                                            <div className="font-semibold text-xs text-gray-700">Active</div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Calendar Grid */}
                    <CalendarGrid
                        year={currentDate.getFullYear()}
                        month={currentDate.getMonth()}
                        employeeData={employeeData}
                        onPunchClick={handlePunchClick}
                    />

                    {/* Punch Edit Modal */}
                    {showPunchModal && (
                        <div className="fixed inset-0 z-50">
                            <PunchEditModal
                                date={selectedDate}
                                punches={dayPunches}
                                editingPunch={editingPunch}
                                onClose={() => {
                                    setShowPunchModal(false);
                                    setEditingPunch(null);
                                }}
                                onEdit={handleEditPunch}
                                onSubmit={submitPunchEdit}
                                onAddPunch={handleAddPunchRequest}
                                canAddPunch={true} // All users can request punch additions
                            />
                        </div>
                    )}

                    {/* Debug info */}
                    {showPunchModal && (
                        <div className="fixed top-4 right-4 bg-black text-white p-2 rounded z-50 text-xs">
                            Modal Open: {selectedDate} | Punches: {dayPunches.length}
                        </div>
                    )}
                </div>
            </div>
        </Layout>
    );
}