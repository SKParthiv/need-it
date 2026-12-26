import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  UserRole,
  OrderStatus,
  Order,
  OrderItem,
  ChatConversation,
  ChatMessage,
  AppNotification,
} from '../types';
import { api, getStoredToken } from '../services/api';

interface WebAppContextType {
  role: UserRole;
  setRole: (role: UserRole) => void;
  currentUser: {
    name: string;
    email: string;
    accountRole: 'customer' | 'helper';
    alias: string;
    hostel: string;
    pickupPoint: string;
    isVerified: boolean;
    upiId?: string;
    helperRegistrationStatus: string;
    verifiedCollateralBalance: number;
    isStaff: boolean;
  };
  isSuperAdmin: boolean;
  googleLogin: (idToken: string, role: 'customer' | 'helper') => Promise<{
    role: UserRole;
    helperRegistrationStatus: string;
    verifiedCollateralBalance: number;
  }>;
  becomeHelper: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: { upi_id?: string; hostel_block?: string; pickup_point?: string }) => Promise<void>;
  refreshCurrentUser: () => Promise<void>;
  orders: Order[];
  refreshOrders: () => Promise<void>;
  addOrder: (order: Omit<Order, 'id' | 'createdAt' | 'handoverCode'>) => Promise<Order>;
  updateOrderStatus: (orderId: string, status: OrderStatus, extra?: Partial<Order>) => Promise<void>;
  getOrderById: (orderId: string) => Order | undefined;
  chats: Record<string, ChatConversation>;
  getChatByOrderId: (orderId: string) => ChatConversation | undefined;
  sendMessage: (orderId: string, text: string, photoUrl?: string) => Promise<void>;
  notifications: AppNotification[];
  markNotificationRead: (id: string) => void;
  proposePrice: (orderId: string, itemId: string, price: number, evidencePhotoUrl?: string) => Promise<void>;
  approvePrices: (orderId: string) => Promise<void>;
  payOrder: (orderId: string, fee?: number) => Promise<Awaited<ReturnType<typeof api.pay>>>;
  confirmPayment: (orderId: string) => Promise<Awaited<ReturnType<typeof api.confirmPayment>>>;
  confirmHandover: (orderId: string, code: string) => Promise<void>;
}

const DEFAULT_USERS: { customer: WebAppContextType['currentUser'] } = {
  customer: {
    // Pre-login placeholder only — replaced by the real Google account the
    // moment sign-in completes. Never a fake identity.
    name: 'Guest',
    email: '',
    accountRole: 'customer',
    alias: '',
    hostel: '',
    pickupPoint: '',
    isVerified: false,
    helperRegistrationStatus: 'not_submitted',
    verifiedCollateralBalance: 0,
    isStaff: false,
  },
};

function mapBackendRequestToOrder(req: any): Order {
  const items: OrderItem[] = (req.items || []).map((it: any) => ({
    id: String(it.id),
    name: it.name,
    quantity: it.quantity,
    expectedPrice: it.expectedPrice,
    actualPrice: it.actualPrice ?? undefined,
    notes: it.notes || '',
    category: it.category || 'Uncategorized',
    status: it.status || 'pending',
    replacementProposal: it.replacementProposal || undefined,
    evidencePhotoUrl: it.evidencePhotoUrl || undefined,
    priceApproved: it.priceApproved ?? false,
  }));

  const itemCost = items.reduce(
    (sum, cur) => cur.status === 'unavailable'
      ? sum
      : sum + (cur.actualPrice ?? cur.expectedPrice) * cur.quantity,
    0
  );
  const helperFee = req.helperFee ?? 0;
  const createdAt = req.createdAt ? new Date(req.createdAt) : null;
  const createdAtTimestamp = createdAt && !Number.isNaN(createdAt.getTime())
    ? createdAt.getTime()
    : null;

  return {
    id: String(req.id),
    customerName: req.customerName || 'Customer',
    customerAlias: req.customerAlias || req.customerName || 'Customer',
    customerHostel: req.customerHostel || '',
    pickupPoint: req.pickupPoint || '',
    items,
    category: req.category || 'Uncategorized',
    neededBy: req.neededBy
      ? new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(req.neededBy))
      : 'Not set',
    neededByAt: req.neededBy || undefined,
    proposedNeededBy: req.proposedNeededBy || undefined,
    isUrgent: !!req.isUrgent,
    isWaitingLong:
      req.status === 'open' &&
      createdAtTimestamp !== null &&
      Date.now() - createdAtTimestamp >= 60 * 60 * 1000,
    helperFee,
    itemCost,
    totalCost: itemCost + helperFee,
    status: req.status as OrderStatus,
    createdAt: createdAtTimestamp === null
      ? ''
      : createdAt?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) || '',
    helperId: req.helperId ? String(req.helperId) : undefined,
    helperName: req.helperName || undefined,
    handoverCode: req.handoverCode || undefined, // server sends it to the customer only
  };
}

const WebAppContext = createContext<WebAppContextType | null>(null);

export const WebAppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [role, setRole] = useState<UserRole>('customer');
  const [currentUser, setCurrentUser] = useState<WebAppContextType['currentUser']>(DEFAULT_USERS.customer);

  const [orders, setOrders] = useState<Order[]>([]);
  const [chats, setChats] = useState<Record<string, ChatConversation>>({});
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const isSuperAdmin = currentUser.isStaff;

  // Load orders from backend
  const refreshOrders = useCallback(async () => {
    try {
      const token = getStoredToken();
      if (!token) return;

      let backendReqs: any[] = [];
      if (role === 'helper') {
        const assigned = await api.getMyRequests('helper');
        if (currentUser.helperRegistrationStatus === 'approved'
            && currentUser.verifiedCollateralBalance >= 100) {
          backendReqs = [...assigned, ...await api.getFeed()];
        } else {
          backendReqs = assigned;
        }
      } else {
        backendReqs = await api.getMyRequests('customer');
      }

      if (Array.isArray(backendReqs)) {
        const mapped = backendReqs.map(mapBackendRequestToOrder);
        setOrders(mapped);
      }
    } catch (err) {
      if ((err as { status?: number })?.status !== 401) {
        console.error('Backend orders refresh failed:', err);
      }
    }
  }, [currentUser.helperRegistrationStatus, currentUser.verifiedCollateralBalance, role]);

  // Initial auth restoration & periodic sync
  useEffect(() => {
    const restoreSession = async () => {
      if (!getStoredToken()) return;
      try {
        applyUser(await api.getMe());
      } catch {
        setCurrentUser(DEFAULT_USERS.customer);
        setRole('customer');
      }
    };
    void restoreSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const sync = () => {
      if (!document.hidden) void refreshOrders();
    };
    sync();
    const timer = setInterval(sync, 5000);
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [refreshOrders]);

  // Notifications: real backend feed, refreshed on a slower cadence than orders.
  const refreshNotifications = useCallback(async () => {
    try {
      const token = getStoredToken();
      if (!token) return;
      const res = await api.listNotifications();
      if (Array.isArray(res?.notifications)) {
        setNotifications(
          res.notifications.map((n: any) => ({
            id: String(n.id),
            title: n.title,
            message: n.message,
            timestamp: n.timestamp,
            read: !!n.read,
            orderId: n.orderId ? String(n.orderId) : undefined,
            type: n.type,
          }))
        );
      }
    } catch (err) {
      if ((err as { status?: number })?.status !== 401) {
        console.error('Backend notifications refresh failed:', err);
      }
    }
  }, []);

  useEffect(() => {
    const sync = () => {
      if (!document.hidden) void refreshNotifications();
    };
    sync();
    const timer = setInterval(sync, 15000);
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [refreshNotifications]);

  // The backend owns identity and role assignment; the UI only selects a portal.
  const applyUser = (user: any): UserRole => {
    const resolved: UserRole = user.role === 'helper'
      ? 'helper'
      : 'customer';
    const accountRole: 'customer' | 'helper' = user.role === 'helper'
      ? 'helper'
      : 'customer';
    setRole(resolved);
    setCurrentUser({
      name: `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username,
      email: user.email,
      accountRole,
      alias: `${user.first_name || ''} ${user.last_name || ''}`.trim(),
      hostel: user.hostel_block || '',
      pickupPoint: user.pickup_point || '',
      isVerified: !!user.is_verified_student,
      upiId: user.upi_id || '',
      helperRegistrationStatus:
        user.helperRegistrationStatus || user.helper_registration_status || 'not_submitted',
      verifiedCollateralBalance:
        user.verifiedCollateralBalance ?? user.collateralBalance ?? 0,
      isStaff: !!user.is_staff,
    });
    return user.is_staff ? 'club' : resolved;
  };

  const updateProfile = async (data: { upi_id?: string; hostel_block?: string; pickup_point?: string }) => {
    const updated = await api.updateMe(data);
    applyUser(updated);
  };

  const refreshCurrentUser = async () => {
    applyUser(await api.getMe());
  };

  const googleLogin = async (idToken: string, gRole: 'customer' | 'helper') => {
    const res = await api.googleLogin(idToken, gRole);
    const resolved = applyUser(res.user);
    setTimeout(refreshOrders, 300);
    return {
      role: resolved,
      helperRegistrationStatus:
        res.user.helperRegistrationStatus || res.user.helper_registration_status || 'not_submitted',
      verifiedCollateralBalance:
        res.user.verifiedCollateralBalance ?? res.user.collateralBalance ?? 0,
    };
  };

  const becomeHelper = async () => {
    applyUser(await api.becomeHelper());
    setRole('helper');
  };

  const logout = async () => {
    await api.logout();
    setOrders([]);
    setChats({});
    setCurrentUser(DEFAULT_USERS.customer);
    setRole('customer');
  };

  const addOrder = async (orderData: Omit<Order, 'id' | 'createdAt' | 'handoverCode'>): Promise<Order> => {
    if (!orderData.neededByAt) {
      throw new Error('A specific delivery deadline is required.');
    }
    const created = await api.createRequest({
      neededBy: orderData.neededByAt,
      pickupPoint: orderData.pickupPoint,
      isUrgent: orderData.isUrgent,
      expectedTotal: orderData.itemCost,
      items: orderData.items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        expectedPrice: item.expectedPrice,
        notes: item.notes || '',
      })),
    });
    const mapped = mapBackendRequestToOrder(created);
    setOrders((prev) => [mapped, ...prev.filter((order) => order.id !== mapped.id)]);
    return mapped;
  };

  const updateOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    extra?: Partial<Order>
  ) => {
    const numericId = parseInt(orderId, 10);
    if (!isNaN(numericId)) {
      try {
        if (status === 'accepted') {
          await api.acceptRequest(numericId);
        } else if (status === 'purchased') {
          await api.markPurchased(numericId);
        } else if (status === 'cancelled') {
          await api.cancelRequest(numericId, extra?.cancellationReason || 'Cancelled by user');
        } else if (status === 'completed') {
          const code = extra?.handoverCode;
          if (code) {
            await api.confirmHandover(numericId, code);
          }
        }
      } catch (error) {
        throw error;
      }
      await refreshOrders();
    }
  };

  const proposePrice = async (orderId: string, itemId: string, price: number, evidencePhotoUrl?: string) => {
    const numOrderId = parseInt(orderId, 10);
    const numItemId = parseInt(itemId, 10);
    if (!isNaN(numOrderId) && !isNaN(numItemId)) {
      await api.proposePrice(numOrderId, numItemId, price, evidencePhotoUrl);
      refreshOrders();
    }
  };

  const approvePrices = async (orderId: string) => {
    const numOrderId = parseInt(orderId, 10);
    if (!isNaN(numOrderId)) {
      await api.approvePrice(numOrderId);
      refreshOrders();
    }
  };

  const payOrder = async (orderId: string, fee: number) => {
    const numOrderId = parseInt(orderId, 10);
    if (isNaN(numOrderId)) throw new Error('Invalid order ID.');
    const response = await api.pay(numOrderId, fee);
    await refreshOrders();
    return response;
  };

  const confirmPayment = async (orderId: string) => {
    // Either side attests the out-of-band UPI transfer happened (customer:
    // "I've paid", helper: "received"). The payment turns held once BOTH
    // have confirmed — the backend owns that rule.
    const numOrderId = parseInt(orderId, 10);
    if (isNaN(numOrderId)) throw new Error('Invalid order ID.');
    const response = await api.confirmPayment(numOrderId);
    await refreshOrders();
    return response;
  };

  const confirmHandover = async (orderId: string, code: string) => {
    const numOrderId = parseInt(orderId, 10);
    if (!isNaN(numOrderId)) {
      await api.confirmHandover(numOrderId, code);
      refreshOrders();
    }
  };

  const getOrderById = (orderId: string) => orders.find((o) => o.id === orderId);

  const getChatByOrderId = (orderId: string) => chats[orderId];

  const sendMessage = async (orderId: string, text: string, photoUrl?: string) => {
    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      senderRole: role === 'customer' ? 'customer' : 'helper',
      senderName: currentUser.name,
      text,
      photoUrl,
      timestamp: 'Just now',
    };

    setChats((prev) => {
      const existing = prev[orderId];
      const prevMsgs = existing ? existing.messages : [];
      return {
        ...prev,
        [orderId]: {
          id: `chat-${orderId}`,
          orderId,
          counterpartName: role === 'customer' ? 'Assigned Helper' : 'Customer',
          counterpartRole: role === 'customer' ? 'helper' : 'customer',
          lastMessage: text,
          lastMessageTime: 'Just now',
          unreadCount: 0,
          isReadOnly: false,
          messages: [...prevMsgs, newMsg],
        },
      };
    });

    const numericId = parseInt(orderId, 10);
    if (!isNaN(numericId)) {
      try {
        await api.sendMessage(numericId, text, photoUrl);
      } catch (e) {
        console.warn('Backend send message notice:', e);
      }
    }
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    api.markNotificationRead(id).catch((e) =>
      console.warn('Backend mark-notification-read notice:', e)
    );
  };

  return (
    <WebAppContext.Provider
      value={{
        role,
        setRole,
        currentUser,
        isSuperAdmin,
        googleLogin,
        becomeHelper,
        logout,
        updateProfile,
        refreshCurrentUser,
        orders,
        refreshOrders,
        addOrder,
        updateOrderStatus,
        getOrderById,
        chats,
        getChatByOrderId,
        sendMessage,
        notifications,
        markNotificationRead,
        proposePrice,
        approvePrices,
        payOrder,
          confirmPayment,
        confirmHandover,
      }}
    >
      {children}
    </WebAppContext.Provider>
  );
};

export const useWebApp = () => {
  const context = useContext(WebAppContext);
  if (!context) {
    throw new Error('useWebApp must be used within a WebAppProvider');
  }
  return context;
};
