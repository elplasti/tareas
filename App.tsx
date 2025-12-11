import React, { useState, useEffect } from 'react';
import { Task, Role, Priority, TaskStatus, Notification, NotificationType, Attachment } from './types';
import TaskModal from './components/TaskModal';
import PriorityBadge from './components/PriorityBadge';
import { Plus, ListTodo, UserCircle2, CalendarDays, AlertCircle, Bell, Check, MessageSquare, FileSpreadsheet, Archive, Trash2, ArrowLeft, Paperclip, RotateCcw } from 'lucide-react';

const LOCAL_STORAGE_KEY = 'taskflow-data-v1';
const NOTIFICATIONS_STORAGE_KEY = 'taskflow-notifications-v1';

const INITIAL_TASKS: Task[] = [
  {
    id: '1',
    title: 'Reporte Mensual de Ventas',
    description: 'Necesito el análisis completo de Q3 con gráficos comparativos respecto al año anterior.',
    priority: Priority.URGENT,
    requestDate: new Date().toISOString(),
    dueDate: new Date(Date.now() + 86400000 * 2).toISOString(), // +2 days
    status: TaskStatus.IN_PROGRESS,
    comments: [
      { id: 'c1', author: Role.BOSS, text: 'Por favor incluir desglose por región.', timestamp: Date.now() - 100000 }
    ],
    isArchived: false,
    isDeleted: false,
    attachments: []
  },
  {
    id: '2',
    title: 'Actualizar Catálogo Web',
    description: 'Subir las nuevas fotos de productos de la colección verano.',
    priority: Priority.ORDINARY,
    requestDate: new Date().toISOString(),
    dueDate: new Date(Date.now() + 86400000 * 5).toISOString(),
    status: TaskStatus.PENDING,
    comments: [],
    isArchived: false,
    isDeleted: false,
    attachments: []
  }
];

type ViewMode = 'active' | 'archived' | 'trash';

export default function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [currentRole, setCurrentRole] = useState<Role>(Role.BOSS);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  
  // Replace simple showArchived boolean with a 3-state view mode
  const [viewMode, setViewMode] = useState<ViewMode>('active');

  // File upload state for new tasks
  const [newAttachments, setNewAttachments] = useState<Attachment[]>([]);

  // Load data
  useEffect(() => {
    const savedTasks = localStorage.getItem(LOCAL_STORAGE_KEY);
    const savedNotifications = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    
    if (savedTasks) {
      // Ensure all tasks have isDeleted and isArchived properties (data migration)
      const parsedTasks = JSON.parse(savedTasks) as Task[];
      const migratedTasks = parsedTasks.map(t => ({
        ...t,
        isDeleted: t.isDeleted === undefined ? false : t.isDeleted,
        isArchived: t.isArchived === undefined ? false : t.isArchived,
        attachments: t.attachments === undefined ? [] : t.attachments
      }));
      setTasks(migratedTasks);
    } else {
      setTasks(INITIAL_TASKS);
    }

    if (savedNotifications) {
      setNotifications(JSON.parse(savedNotifications));
    }
  }, []);

  // Save data
  useEffect(() => {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(notifications));
  }, [notifications]);

  // Check for due dates periodically (or on load/role change)
  useEffect(() => {
    const checkDueDates = () => {
      const now = new Date().getTime();
      const twentyFourHours = 24 * 60 * 60 * 1000;

      tasks.forEach(task => {
        if (task.status === TaskStatus.COMPLETED || task.isArchived || task.isDeleted) return;

        const dueDate = new Date(task.dueDate).getTime();
        const timeDiff = dueDate - now;

        if (timeDiff > 0 && timeDiff < twentyFourHours) {
          const alreadyNotified = notifications.some(
            n => n.taskId === task.id && 
                 n.type === NotificationType.DUE_SOON && 
                 n.recipientRole === Role.EMPLOYEE &&
                 !n.read
          );

          if (!alreadyNotified) {
            addNotification({
              taskId: task.id,
              type: NotificationType.DUE_SOON,
              message: `La tarea "${task.title}" vence en menos de 24 horas.`,
              recipientRole: Role.EMPLOYEE
            });
          }
        }
      });
    };

    checkDueDates();
    const interval = setInterval(checkDueDates, 60000 * 60); 
    return () => clearInterval(interval);
  }, [tasks, notifications]);

  const addNotification = (partialNotif: Omit<Notification, 'id' | 'timestamp' | 'read'>) => {
    const newNotif: Notification = {
      id: Date.now().toString() + Math.random().toString(),
      timestamp: Date.now(),
      read: false,
      ...partialNotif
    };
    setNotifications(prev => [newNotif, ...prev]);
  };

  const handleUpdateTask = (updatedTask: Task) => {
    const oldTask = tasks.find(t => t.id === updatedTask.id);
    
    if (oldTask && !updatedTask.isArchived && !updatedTask.isDeleted) {
      if (oldTask.status !== TaskStatus.COMPLETED && updatedTask.status === TaskStatus.COMPLETED) {
        addNotification({
          taskId: updatedTask.id,
          type: NotificationType.TASK_COMPLETED,
          message: `La tarea "${updatedTask.title}" ha sido marcada como completada.`,
          recipientRole: Role.BOSS
        });
      }

      if (updatedTask.comments.length > oldTask.comments.length) {
        const newComment = updatedTask.comments[updatedTask.comments.length - 1];
        const recipient = newComment.author === Role.BOSS ? Role.EMPLOYEE : Role.BOSS;
        
        addNotification({
          taskId: updatedTask.id,
          type: NotificationType.NEW_COMMENT,
          message: `Nuevo comentario de ${newComment.author} en "${updatedTask.title}".`,
          recipientRole: recipient
        });
      }
    }

    setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t));
    setSelectedTask(updatedTask);
  };

  // Helper to read files
  const convertFileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = error => reject(error);
      reader.readAsDataURL(file);
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const filesArray = Array.from(e.target.files);
      const processedAttachments: Attachment[] = [];

      for (const item of filesArray) {
        const file = item as File;
        try {
          const base64 = await convertFileToBase64(file);
          processedAttachments.push({
            id: Date.now() + Math.random().toString(),
            name: file.name,
            type: file.type,
            data: base64
          });
        } catch (err) {
          console.error("Error reading file", err);
        }
      }
      setNewAttachments(prev => [...prev, ...processedAttachments]);
    }
  };

  // Soft Delete (Move to Trash)
  const handleSoftDeleteTask = (taskId: string) => {
    if (window.confirm('¿Mover esta tarea a la papelera?')) {
      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, isDeleted: true } : t));
      setSelectedTask(null);
    }
  };

  // Hard Delete (Permanent)
  const handlePermanentDeleteTask = (taskId: string) => {
    if (window.confirm('¿Eliminar DEFINITIVAMENTE? Esta acción no se puede deshacer.')) {
      setTasks(prev => prev.filter(t => t.id !== taskId));
      setSelectedTask(null);
    }
  };

  // Restore from Trash
  const handleRestoreTask = (task: Task) => {
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, isDeleted: false, isArchived: false } : t));
    setSelectedTask(null);
  };

  const handleArchiveTask = (task: Task) => {
    const updatedTask = { ...task, isArchived: true };
    setTasks(prev => prev.map(t => t.id === task.id ? updatedTask : t));
    setSelectedTask(null); 
  };

  const handleUnarchiveTask = (task: Task) => {
      const updatedTask = { ...task, isArchived: false };
      setTasks(prev => prev.map(t => t.id === task.id ? updatedTask : t));
      setSelectedTask(null);
  }

  const handleCreateTask = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    const newTask: Task = {
      id: Date.now().toString(),
      title: formData.get('title') as string,
      description: formData.get('description') as string,
      priority: formData.get('priority') as Priority,
      dueDate: formData.get('dueDate') as string,
      requestDate: new Date().toISOString(),
      status: TaskStatus.PENDING,
      comments: [],
      isArchived: false,
      isDeleted: false,
      attachments: newAttachments
    };

    setTasks([newTask, ...tasks]);
    setNewAttachments([]);
    
    addNotification({
      taskId: newTask.id,
      type: NotificationType.NEW_TASK,
      message: `Nueva tarea asignada: "${newTask.title}".`,
      recipientRole: Role.EMPLOYEE
    });

    setIsCreateModalOpen(false);
  };

  const handleNotificationClick = (notif: Notification) => {
    setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, read: true } : n));
    const task = tasks.find(t => t.id === notif.taskId);
    if (task) {
      setSelectedTask(task);
      setIsNotificationsOpen(false);
    }
  };

  const markAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const downloadReport = () => {
    const headers = [
      'ID', 'Título', 'Descripción', 'Prioridad', 'Estado', 
      'Fecha Solicitud', 'Fecha Límite', 'Fecha Entrega', 'Último Comentario', 'Eliminada'
    ];

    const rows = tasks.map(t => [
      t.id,
      `"${t.title.replace(/"/g, '""')}"`,
      `"${t.description.replace(/"/g, '""')}"`,
      t.priority,
      t.status,
      new Date(t.requestDate).toLocaleDateString(),
      new Date(t.dueDate).toLocaleDateString(),
      t.deliveryDate ? new Date(t.deliveryDate).toLocaleDateString() : 'Pendiente',
      t.comments.length > 0 ? `"${t.comments[t.comments.length - 1].text.replace(/"/g, '""')}"` : 'Sin comentarios',
      t.isDeleted ? 'Sí' : 'No'
    ]);

    const csvContent = '\uFEFF' + [
      headers.join(','), 
      ...rows.map(r => r.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `reporte_tareas_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getPriorityColor = (p: Priority) => {
      switch(p) {
          case Priority.URGENT: return 'border-l-rose-500';
          case Priority.PRIORITY: return 'border-l-orange-500';
          case Priority.IMPORTANT: return 'border-l-blue-500';
          default: return 'border-l-slate-300';
      }
  };

  const myNotifications = notifications.filter(n => n.recipientRole === currentRole);
  const unreadCount = myNotifications.filter(n => !n.read).length;

  // Filter Logic
  const filteredTasks = tasks.filter(t => {
    if (viewMode === 'trash') return !!t.isDeleted; // Ensure boolean
    if (viewMode === 'archived') return t.isArchived && !t.isDeleted;
    return !t.isArchived && !t.isDeleted;
  });

  const getPageTitle = () => {
    switch(viewMode) {
      case 'trash': return 'Papelera de Reciclaje';
      case 'archived': return 'Archivo de Tareas';
      default: return 'Panel de Tareas';
    }
  };

  const getPageDescription = () => {
    switch(viewMode) {
      case 'trash': return 'Gestiona las tareas eliminadas. Puedes restaurarlas o borrarlas definitivamente.';
      case 'archived': return 'Historial de tareas completadas.';
      default: return currentRole === Role.BOSS 
        ? 'Gestiona y asigna tareas a tu equipo.' 
        : 'Revisa tus pendientes y mantén informada a tu jefa.';
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-10">
      {/* Navigation Bar */}
      <nav className="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center gap-2">
              <div className="bg-indigo-600 p-2 rounded-lg text-white">
                <ListTodo size={24} />
              </div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight hidden sm:block">Gestor de Tareas</h1>
            </div>
            
            <div className="flex items-center gap-4">
              
              {/* Role Switcher */}
              <div className="flex items-center gap-2 bg-slate-100 rounded-full p-1 pr-4 border border-slate-200">
                <div className="bg-white p-1.5 rounded-full shadow-sm text-slate-600">
                    <UserCircle2 size={20} />
                </div>
                <select 
                  value={currentRole}
                  onChange={(e) => setCurrentRole(e.target.value as Role)}
                  className="bg-transparent border-none text-sm font-medium text-slate-700 focus:ring-0 cursor-pointer outline-none"
                >
                  <option value={Role.BOSS}>Modo: Jimena</option>
                  <option value={Role.EMPLOYEE}>Modo: Juan Carlos</option>
                </select>
              </div>

              {/* Notification Bell */}
              <div className="relative">
                <button 
                  onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                  className="p-2 text-slate-500 hover:bg-slate-100 rounded-full transition-colors relative"
                >
                  <Bell size={24} />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 bg-red-500 text-white text-[10px] font-bold w-4 h-4 flex items-center justify-center rounded-full border-2 border-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {/* Notifications Dropdown */}
                {isNotificationsOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setIsNotificationsOpen(false)}></div>
                    <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-xl border border-gray-100 z-20 overflow-hidden">
                      <div className="p-3 border-b border-gray-100 flex justify-between items-center bg-slate-50">
                        <h3 className="font-semibold text-slate-700 text-sm">Notificaciones</h3>
                        {unreadCount > 0 && (
                          <button onClick={markAllAsRead} className="text-xs text-indigo-600 hover:underline">
                            Marcar leídas
                          </button>
                        )}
                      </div>
                      <div className="max-h-96 overflow-y-auto">
                        {myNotifications.length === 0 ? (
                          <div className="p-6 text-center text-slate-400 text-sm">
                            No tienes notificaciones.
                          </div>
                        ) : (
                          myNotifications.map(notif => (
                            <div 
                              key={notif.id} 
                              onClick={() => handleNotificationClick(notif)}
                              className={`p-3 border-b border-gray-50 hover:bg-slate-50 cursor-pointer transition-colors flex gap-3 ${!notif.read ? 'bg-indigo-50/50' : ''}`}
                            >
                              <div className={`mt-1 p-1.5 rounded-full h-fit ${
                                notif.type === NotificationType.DUE_SOON ? 'bg-red-100 text-red-600' :
                                notif.type === NotificationType.TASK_COMPLETED ? 'bg-green-100 text-green-600' :
                                'bg-blue-100 text-blue-600'
                              }`}>
                                {notif.type === NotificationType.DUE_SOON && <AlertCircle size={14} />}
                                {notif.type === NotificationType.TASK_COMPLETED && <Check size={14} />}
                                {(notif.type === NotificationType.NEW_TASK || notif.type === NotificationType.NEW_COMMENT) && <MessageSquare size={14} />}
                              </div>
                              <div className="flex-1">
                                <p className={`text-sm ${!notif.read ? 'font-semibold text-slate-800' : 'text-slate-600'}`}>
                                  {notif.message}
                                </p>
                                <span className="text-[10px] text-slate-400 block mt-1">
                                  {new Date(notif.timestamp).toLocaleDateString()} {new Date(notif.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                                </span>
                              </div>
                              {!notif.read && (
                                <div className="w-2 h-2 bg-indigo-600 rounded-full self-center"></div>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Actions Bar */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-bold text-slate-800">
                  {getPageTitle()}
              </h2>
              {viewMode !== 'active' && (
                  <button onClick={() => setViewMode('active')} className="text-sm text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full flex items-center gap-1 hover:bg-indigo-100">
                      <ArrowLeft size={14} /> Volver al panel
                  </button>
              )}
            </div>
            <p className="text-slate-500">
              {getPageDescription()}
            </p>
          </div>
          
          <div className="flex flex-wrap gap-2">
            <button
                onClick={downloadReport}
                className="flex items-center gap-2 bg-white text-slate-700 border border-slate-300 px-4 py-2.5 rounded-lg hover:bg-slate-50 transition-colors font-medium shadow-sm"
                title="Descargar reporte Excel"
            >
                <FileSpreadsheet size={18} className="text-green-600" />
                <span className="hidden sm:inline">Reporte</span>
            </button>

            {currentRole === Role.BOSS && (
                <>
                    {viewMode !== 'archived' && (
                        <button
                            onClick={() => setViewMode('archived')}
                            className="flex items-center gap-2 bg-white text-slate-700 border border-slate-300 px-4 py-2.5 rounded-lg hover:bg-slate-50 transition-colors font-medium shadow-sm"
                            title="Ver Tareas Archivadas"
                        >
                            <Archive size={18} className="text-amber-600" />
                            <span className="hidden sm:inline">Archivo</span>
                        </button>
                    )}
                    
                    {viewMode !== 'trash' && (
                         <button
                            onClick={() => setViewMode('trash')}
                            className="flex items-center gap-2 bg-white text-slate-700 border border-slate-300 px-4 py-2.5 rounded-lg hover:bg-slate-50 transition-colors font-medium shadow-sm"
                            title="Ver Papelera de Reciclaje"
                        >
                            <Trash2 size={18} className="text-red-600" />
                            <span className="hidden sm:inline">Papelera</span>
                        </button>
                    )}
                </>
            )}

            {currentRole === Role.BOSS && viewMode === 'active' && (
              <button 
                onClick={() => setIsCreateModalOpen(true)}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-lg shadow-lg shadow-indigo-200 transition-all active:scale-95 font-medium"
              >
                <Plus size={20} />
                Nueva Tarea
              </button>
            )}
          </div>
        </div>

        {/* Task Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTasks.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center py-20 text-slate-400 bg-white rounded-xl border border-dashed border-slate-300">
              {viewMode === 'trash' ? <Trash2 size={48} className="mb-4 opacity-50" /> : 
               viewMode === 'archived' ? <Archive size={48} className="mb-4 opacity-50" /> : 
               <ListTodo size={48} className="mb-4 opacity-50" />}
              <p className="text-lg">
                  {viewMode === 'trash' ? 'La papelera está vacía' : 
                   viewMode === 'archived' ? 'No hay tareas archivadas' : 
                   'No hay tareas pendientes'}
              </p>
            </div>
          ) : (
            filteredTasks.map((task) => (
              <div 
                key={task.id}
                onClick={() => setSelectedTask(task)}
                className={`bg-white rounded-xl shadow-sm hover:shadow-md transition-all cursor-pointer border border-slate-100 border-l-4 overflow-hidden group 
                    ${getPriorityColor(task.priority)} 
                    ${task.isArchived ? 'opacity-75 grayscale-[0.5]' : ''}
                    ${task.isDeleted ? 'opacity-60 border-l-gray-400' : ''}
                `}
              >
                <div className="p-5">
                  <div className="flex justify-between items-start mb-3">
                    <PriorityBadge priority={task.priority} />
                    <span className={`text-[10px] uppercase font-bold tracking-wider ${
                        task.status === TaskStatus.COMPLETED ? 'text-green-600' : 
                        task.status === TaskStatus.IN_PROGRESS ? 'text-amber-600' : 'text-slate-400'
                    }`}>
                        {task.status}
                    </span>
                  </div>
                  
                  <h3 className="font-bold text-slate-800 text-lg mb-2 line-clamp-1 group-hover:text-indigo-600 transition-colors">
                    {task.title}
                  </h3>
                  <p className="text-slate-500 text-sm line-clamp-2 mb-4 h-10">
                    {task.description}
                  </p>
                  
                  <div className="flex items-center justify-between text-xs text-slate-500 pt-4 border-t border-slate-50 mt-2">
                    <div className="flex items-center gap-1.5" title="Fecha Límite (Due Date)">
                        <AlertCircle size={14} className={
                           !task.isDeleted && !task.isArchived && new Date(task.dueDate).getTime() - Date.now() < 86400000 && task.status !== TaskStatus.COMPLETED
                             ? "text-red-500 animate-pulse" 
                             : "text-red-400"
                        } />
                        <span className={`font-medium ${
                           !task.isDeleted && !task.isArchived && new Date(task.dueDate).getTime() - Date.now() < 86400000 && task.status !== TaskStatus.COMPLETED
                             ? "text-red-600" 
                             : "text-slate-700"
                        }`}>
                            {new Date(task.dueDate).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
                        </span>
                    </div>
                    
                    <div className="flex gap-3">
                        {task.attachments && task.attachments.length > 0 && (
                             <div className="flex items-center gap-1" title="Archivos adjuntos">
                                <Paperclip size={14} className="text-slate-400" />
                                <span>{task.attachments.length}</span>
                             </div>
                        )}
                        {task.comments && task.comments.length > 0 && (
                            <div className="flex items-center gap-1" title="Comentarios">
                                <MessageSquare size={14} className="text-slate-400" />
                                <span>{task.comments.length}</span>
                            </div>
                        )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </main>

      {/* Create Task Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden max-h-[90vh] overflow-y-auto">
                <div className="p-6 border-b border-gray-100 flex justify-between items-center">
                    <h3 className="text-lg font-bold text-slate-800">Crear Nueva Tarea</h3>
                    <button onClick={() => { setIsCreateModalOpen(false); setNewAttachments([]); }} className="text-slate-400 hover:text-slate-600"><Plus size={24} className="rotate-45" /></button>
                </div>
                <form onSubmit={handleCreateTask} className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Título</label>
                        <input required name="title" type="text" className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Descripción</label>
                        <textarea required name="description" rows={3} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"></textarea>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Prioridad</label>
                            <select name="priority" className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none">
                                <option value={Priority.URGENT}>Urgente</option>
                                <option value={Priority.PRIORITY}>Prioritario</option>
                                <option value={Priority.IMPORTANT}>Importante</option>
                                <option value={Priority.ORDINARY}>Ordinaria</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Due Date (Límite)</label>
                            <input required name="dueDate" type="date" className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" />
                        </div>
                    </div>

                    {/* File Attachment Section for New Tasks */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">Adjuntar Archivos</label>
                        <div className="flex items-center gap-2">
                            <label htmlFor="file-upload" className="cursor-pointer flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-600 px-4 py-2 rounded-lg text-sm transition">
                                <Paperclip size={16} /> Seleccionar archivos
                            </label>
                            <input 
                                id="file-upload" 
                                type="file" 
                                multiple 
                                accept=".jpg,.jpeg,.png,.gif,.txt,.pdf" 
                                onChange={handleFileUpload} 
                                className="hidden" 
                            />
                        </div>
                        {newAttachments.length > 0 && (
                            <div className="mt-3 space-y-2">
                                {newAttachments.map((att, idx) => (
                                    <div key={idx} className="flex items-center gap-2 text-sm bg-slate-50 p-2 rounded border border-slate-100">
                                        <Paperclip size={14} className="text-slate-400" />
                                        <span className="truncate flex-1 text-slate-700">{att.name}</span>
                                        <button 
                                            type="button" 
                                            onClick={() => setNewAttachments(prev => prev.filter((_, i) => i !== idx))}
                                            className="text-red-400 hover:text-red-600"
                                        >
                                            <Plus size={16} className="rotate-45" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="pt-4 flex justify-end gap-3">
                        <button type="button" onClick={() => { setIsCreateModalOpen(false); setNewAttachments([]); }} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium">Cancelar</button>
                        <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium">Asignar Tarea</button>
                    </div>
                </form>
            </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedTask && (
        <TaskModal 
          task={selectedTask} 
          isOpen={!!selectedTask} 
          currentUser={currentRole}
          onClose={() => setSelectedTask(null)}
          onUpdateTask={handleUpdateTask}
          onDelete={() => handleSoftDeleteTask(selectedTask.id)}
          onPermanentDelete={() => handlePermanentDeleteTask(selectedTask.id)}
          onRestore={() => handleRestoreTask(selectedTask)}
          onArchive={() => handleArchiveTask(selectedTask)}
          onUnarchive={() => handleUnarchiveTask(selectedTask)}
        />
      )}
    </div>
  );
}