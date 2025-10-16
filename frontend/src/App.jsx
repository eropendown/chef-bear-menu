import React, { useState, useEffect } from 'react';
import { Layout, Nav, Button, Card, Input, Modal, Toast, Avatar, Typography, Space, Tag, Divider, Select, TextArea, Empty, List, Badge, InputNumber } from '@douyinfe/semi-ui';
import { IconSun, IconMoon, IconHome, IconUserCircle, IconCart, IconPlus, IconDelete, IconUserAdd, IconImage } from '@douyinfe/semi-icons';

import CreateDishForm from "./CreateDishForm.jsx";

const API_BASE = 'api';
const { Header, Content } = Layout;
const { Title, Text, Paragraph } = Typography;

export default function FamilyMenuApp() {
  const [darkMode, setDarkMode] = useState(false);
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [currentView, setCurrentView] = useState('login');
  const [families, setFamilies] = useState([]);
  const [currentFamily, setCurrentFamily] = useState(null);
  const [dishes, setDishes] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [showAIModal, setShowAIModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteInfo, setInviteInfo] = useState({ invite_code: '', invite_link: '' });
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [loading, setLoading] = useState(false);


  // 检查URL中的邀请码
  useEffect(() => {
    const path = window.location.pathname;
    const match = path.match(/\/join\/([A-Z0-9]+)/);
    if (match && token) {
      const inviteCode = match[1];
      joinFamilyByCode(inviteCode);
      window.history.replaceState({}, '', '/');
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      fetchFamilies();
    }
  }, [token]);

  useEffect(() => {
    if (currentFamily) {
      fetchDishes();
      fetchOrders();
    }
  }, [currentFamily]);

  useEffect(() => {
    const body = document.body;
    if (darkMode) {
      body.setAttribute('theme-mode', 'dark');
    } else {
      body.removeAttribute('theme-mode');
    }
  }, [darkMode]);

  const apiCall = async (endpoint, method = 'GET', body = null) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const options = { method, headers };
    if (body) options.body = JSON.stringify(body);

    const response = await fetch(`${API_BASE}${endpoint}`, options);
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || '请求失败');
    }
    return response.json();
  };

  const handleLogin = async (isRegister = false) => {
    if (!loginForm.username.trim()) {
      Toast.error('请输入用户名');
      return;
    }
    if (!loginForm.password) {
      Toast.error('请输入密码');
      return;
    }
    if (isRegister && loginForm.password.length < 3) {
      Toast.error('密码长度至少3位');
      return;
    }

    try {
      setLoading(true);
      const endpoint = isRegister ? '/register' : '/login';
      const data = await apiCall(endpoint, 'POST', {
        username: loginForm.username.trim(),
        password: loginForm.password
      });
      setToken(data.access_token);
      localStorage.setItem('token', data.access_token);
      setCurrentView('families');
      setLoginForm({ username: '', password: '' });
      Toast.success(isRegister ? '注册成功' : '登录成功');
    } catch (error) {
      Toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setToken(null);
    localStorage.removeItem('token');
    setCurrentView('login');
    setCurrentFamily(null);
    Toast.success('已退出登录');
  };

  const fetchFamilies = async () => {
    try {
      const data = await apiCall('/families');
      setFamilies(data);
    } catch (error) {
      Toast.error(error.message);
    }
  };

  const fetchDishes = async () => {
    try {
      const data = await apiCall(`/families/${currentFamily.id}/dishes`);
      setDishes(data);
    } catch (error) {
      Toast.error(error.message);
    }
  };

  const fetchOrders = async () => {
    try {
      const data = await apiCall(`/families/${currentFamily.id}/orders`);
      setOrders(data);
    } catch (error) {
      console.error(error);
    }
  };

  const createOrder = async (dishId) => {
    try {
      await apiCall('/orders', 'POST', { dish_id: dishId, quantity: 1 });
      Toast.success('下单成功！');
      fetchOrders();
    } catch (error) {
      Toast.error(error.message);
    }
  };

  const deleteDish = async (dishId) => {
    Modal.confirm({
      title: '确认删除',
      content: '确定要删除这个菜品吗？',
      onOk: async () => {
        try {
          await apiCall(`/dishes/${dishId}`, 'DELETE');
          Toast.success('删除成功');
          fetchDishes();
        } catch (error) {
          Toast.error(error.message);
        }
      }
    });
  };

  const chatWithAI = async () => {
    if (!aiPrompt.trim()) {
      Toast.warning('请输入问题');
      return;
    }
    try {
      setLoading(true);
      setAiResponse('AI正在思考中...');
      const data = await apiCall('/ai/chat', 'POST', { prompt: aiPrompt });
      setAiResponse(data.response);
    } catch (error) {
      console.error(error)
      setAiResponse('AI服务暂时不可用');
    } finally {
      setLoading(false);
    }
  };

  const joinFamilyByCode = async (code) => {
    try {
      const data = await apiCall('/families/join', 'POST', { invite_code: code.toUpperCase() });
      Toast.success(`成功加入家庭：${data.family_name}`);
      fetchFamilies();
      setCurrentView('families');
    } catch (error) {
      Toast.error(error.message);
    }
  };

  const showInviteInfo = async (familyId) => {
    try {
      const data = await apiCall(`/families/${familyId}/invite-info`);
      setInviteInfo(data);
      setShowInviteModal(true);
    } catch (error) {
      Toast.error(error.message);
    }
  };

  const copyToClipboard = (text, type) => {
    navigator.clipboard.writeText(text).then(() => {
      Toast.success(`${type}已复制到剪贴板`);
    }).catch(() => {
      Toast.error('复制失败');
    });
  };

  // 登录/注册界面
  if (!token) {
    return (
      <Layout style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Card
          style={{ width: 400, padding: 24 }}
          title={<Title heading={3} style={{ textAlign: 'center' }}>chef bear menu</Title>}
        >
          <div style={{ marginBottom: 16 }}>
            <div style={{ marginBottom: 8 }}>
              <Text strong>用户名</Text>
            </div>
            <Input
              placeholder="请输入用户名"
              value={loginForm.username}
              onChange={(val) => setLoginForm({ ...loginForm, username: val })}
              style={{ width: '100%' }}
            />
          </div>
          <div style={{ marginBottom: 16 }}>
            <div style={{ marginBottom: 8 }}>
              <Text strong>密码</Text>
            </div>
            <Input
              type="password"
              placeholder="请输入密码"
              value={loginForm.password}
              onChange={(val) => setLoginForm({ ...loginForm, password: val })}
              style={{ width: '100%' }}
            />
          </div>
          <Space style={{ width: '100%', marginTop: 16 }} spacing="medium">
            <Button
              theme="solid"
              type="primary"
              block
              loading={loading}
              onClick={() => handleLogin(false)}
            >
              登录
            </Button>
            <Button
              theme="solid"
              type="secondary"
              block
              loading={loading}
              onClick={() => handleLogin(true)}
            >
              注册
            </Button>
          </Space>
        </Card>
      </Layout>
    );
  }

  // 主界面
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ backgroundColor: 'var(--semi-color-bg-1)' }}>
        <Nav mode="horizontal">
          <Nav.Header>
            <Title heading={4} style={{ margin: 0 }}>家庭菜单</Title>
          </Nav.Header>
          <Nav.Footer>
            <Button
              icon={darkMode ? <IconSun /> : <IconMoon />}
              theme="borderless"
              onClick={() => setDarkMode(!darkMode)}
            />
            <Button
              icon={<IconUserCircle />}
              theme="borderless"
              onClick={handleLogout}
            >
              退出登录
            </Button>
          </Nav.Footer>
        </Nav>
      </Header>

      <Content style={{ padding: 24, maxWidth: 1200, margin: '0 auto', width: '100%' }}>
        {/* 家庭选择视图 */}
        {currentView === 'families' && (
          <div>
            <CreateFamilyForm onSuccess={fetchFamilies} apiCall={apiCall} />
            <Divider margin="24px" />

            {/* 通过邀请码加入 */}
            <Card title={<Title heading={4}>加入家庭</Title>} style={{ marginBottom: 24 }}>
              <JoinByCodeForm onJoin={joinFamilyByCode} />
            </Card>

            <Divider margin="24px" />
            <Title heading={4}>我的家庭</Title>
            {families.length === 0 ? (
              <Empty description="还没有家庭，快来创建第一个吧！" />
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
                {families.map(family => (
                  <Card
                    key={family.id}
                    title={family.name}
                    headerExtraContent={
                      <Tag color={family.role === 'owner' ? 'blue' : family.role === 'member' ? 'green' : 'orange'}>
                        {family.role === 'owner' ? '拥有者' : family.role === 'member' ? '成员' : '访客'}
                      </Tag>
                    }
                    style={{ cursor: 'pointer' }}
                  >
                    <div onClick={() => {
                      setCurrentFamily(family);
                      setCurrentView('dishes');
                    }}>
                      <Text type="tertiary">创建于: {new Date(family.created_at).toLocaleDateString('zh-CN')}</Text>
                      {family.invite_code && family.role !== 'visitor' && (
                        <div style={{ marginTop: 8 }}>
                          <Text type="secondary" size="small">邀请码: {family.invite_code}</Text>
                        </div>
                      )}
                    </div>
                    {family.role !== 'visitor' && (
                      <Button
                        size="small"
                        theme="borderless"
                        type="primary"
                        onClick={(e) => {
                          e.stopPropagation();
                          showInviteInfo(family.id);
                        }}
                        style={{ marginTop: 8, width: '100%' }}
                      >
                        查看邀请信息
                      </Button>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 菜品列表视图 */}
        {currentView === 'dishes' && currentFamily && (
          <div>
            <Space spacing="medium" style={{ marginBottom: 16 }}>
              <Button onClick={() => setCurrentView('families')} icon={<IconHome />}>
                返回家庭
              </Button>
              {currentFamily.role !== 'visitor' && (
                <>
                  <Button
                    theme="solid"
                    type="primary"
                    icon={<IconPlus />}
                    onClick={() => setCurrentView('createDish')}
                  >
                    创建菜品
                  </Button>
                  <Button
                    theme="solid"
                    type="secondary"
                    icon={<IconCart />}
                    onClick={() => setCurrentView('orders')}
                  >
                    订单管理
                  </Button>
                  <Button
                    theme="solid"
                    type="tertiary"
                    icon={<IconUserAdd />}
                    onClick={() => setCurrentView('invite')}
                  >
                    邀请成员
                  </Button>
                </>
              )}
            </Space>

            <Title heading={3}>{currentFamily.name} - 菜单</Title>

            {dishes.length === 0 ? (
              <Empty description="还没有菜品，快来创建第一个吧！" />
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16, marginTop: 16 }}>
                {dishes.map(dish => (
                  <Card
                    key={dish.id}
                    cover={
                      dish.image_url ? (
                        <img src={dish.image_url} alt={dish.name} style={{ width: '100%', height: 200, objectFit: 'cover' }} />
                      ) : (
                        <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--semi-color-fill-0)' }}>
                          <IconImage size="extra-large" style={{ color: 'var(--semi-color-text-2)' }} />
                        </div>
                      )
                    }
                    title={dish.name}
                    headerExtraContent={
                      currentFamily.role !== 'visitor' && (
                        <Button
                          icon={<IconDelete />}
                          type="danger"
                          theme="borderless"
                          size="small"
                          onClick={() => deleteDish(dish.id)}
                        />
                      )
                    }
                  >
                    {currentFamily.role !== 'visitor' && (
                      <>
                        <Paragraph ellipsis={{ rows: 2 }} style={{ marginBottom: 8 }}>
                          {dish.description}
                        </Paragraph>
                        <Text type="tertiary" size="small">食材: {dish.ingredients}</Text>
                      </>
                    )}
                    <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text strong style={{ fontSize: 18, color: 'var(--semi-color-primary)' }}>
                        ¥{dish.price}
                      </Text>
                      <Button
                        theme="solid"
                        type="primary"
                        onClick={() => createOrder(dish.id)}
                      >
                        点菜
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 创建菜品视图 */}
        {currentView === 'createDish' && (
          <div>
            <Button onClick={() => setCurrentView('dishes')} style={{ marginBottom: 16 }}>
              返回
            </Button>
            <CreateDishForm
              familyId={currentFamily.id}
              apiCall={apiCall}
              onSuccess={() => {
                setCurrentView('dishes');
                fetchDishes();
              }}
              onAIClick={() => setShowAIModal(true)}
            />
          </div>
        )}

        {/* 订单管理视图 */}
        {currentView === 'orders' && (
          <div>
            <Button onClick={() => setCurrentView('dishes')} style={{ marginBottom: 16 }}>
              返回
            </Button>
            <Title heading={3}>订单管理</Title>
            {orders.length === 0 ? (
              <Empty description="暂无订单" />
            ) : (
              <List
                dataSource={orders}
                renderItem={order => (
                  <List.Item
                    header={<Avatar size="small">{order.user.charAt(0)}</Avatar>}
                    main={
                      <div>
                        <Title heading={5}>{order.dish_name}</Title>
                        <Text type="tertiary">数量: {order.quantity} | 点餐人: {order.user}</Text>
                        {order.note && <div><Text type="tertiary">备注: {order.note}</Text></div>}
                        <Text type="tertiary" size="small">{new Date(order.created_at).toLocaleString('zh-CN')}</Text>
                      </div>
                    }
                    extra={
                      <Badge
                        count={order.status === 'pending' ? '待处理' : order.status === 'completed' ? '已完成' : '已取消'}
                        type={order.status === 'pending' ? 'warning' : order.status === 'completed' ? 'success' : 'tertiary'}
                      />
                    }
                  />
                )}
              />
            )}
          </div>
        )}

        {/* 邀请成员视图 */}
        {currentView === 'invite' && (
          <div>
            <Button onClick={() => setCurrentView('dishes')} style={{ marginBottom: 16 }}>
              返回
            </Button>
            <InviteMemberForm
              familyId={currentFamily.id}
              apiCall={apiCall}
            />
          </div>
        )}
      </Content>

      {/* AI助手弹窗 */}
      <Modal
        title="AI烹饪助手"
        visible={showAIModal}
        onCancel={() => setShowAIModal(false)}
        footer={null}
        style={{ width: 600 }}
      >
        <TextArea
          placeholder="向AI助手提问，例如：这道菜需要哪些食材？烹饪步骤是什么？"
          rows={4}
          value={aiPrompt}
          onChange={setAiPrompt}
        />
        <Button
          theme="solid"
          type="primary"
          block
          loading={loading}
          onClick={chatWithAI}
          style={{ marginTop: 12 }}
        >
          询问AI
        </Button>
        {aiResponse && (
          <Card style={{ marginTop: 16, backgroundColor: 'var(--semi-color-fill-0)' }}>
            <Paragraph>{aiResponse}</Paragraph>
          </Card>
        )}
      </Modal>

      {/* 邀请信息弹窗 */}
      <Modal
        title="邀请成员"
        visible={showInviteModal}
        onCancel={() => setShowInviteModal(false)}
        footer={null}
        style={{ width: 500 }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <div style={{ marginBottom: 8 }}><Text strong>邀请码</Text></div>
            <Space>
              <Input
                value={inviteInfo.invite_code}
                readOnly
                style={{ width: 200 }}
              />
              <Button
                theme="solid"
                type="primary"
                onClick={() => copyToClipboard(inviteInfo.invite_code, '邀请码')}
              >
                复制
              </Button>
            </Space>
          </div>
          <div>
            <div style={{ marginBottom: 8 }}><Text strong>邀请链接</Text></div>
            <Space>
              <Input
                value={inviteInfo.invite_link}
                readOnly
                style={{ width: 300 }}
              />
              <Button
                theme="solid"
                type="primary"
                onClick={() => copyToClipboard(inviteInfo.invite_link, '邀请链接')}
              >
                复制
              </Button>
            </Space>
          </div>
          <Text type="tertiary" size="small">
            将邀请码或邀请链接分享给好友，他们登录后即可加入家庭
          </Text>
        </div>
      </Modal>
    </Layout>
  );
}

// 创建家庭表单组件
function CreateFamilyForm({ onSuccess, apiCall }) {
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!name.trim()) {
      Toast.warning('请输入家庭名称');
      return;
    }
    try {
      setLoading(true);
      await apiCall('/families', 'POST', { name: name.trim() });
      Toast.success('创建成功');
      setName('');
      onSuccess();
    } catch (error) {
      Toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card title={<Title heading={4}>创建新家庭</Title>}>
      <Space>
        <Input
          placeholder="输入家庭名称"
          value={name}
          onChange={setName}
          style={{ width: 300 }}
        />
        <Button theme="solid" type="primary" loading={loading} onClick={handleSubmit}>
          创建
        </Button>
      </Space>
    </Card>
  );
}


// 邀请成员表单组件
function InviteMemberForm({ familyId, apiCall }) {
  const [form, setForm] = useState({ username: '', role: 'member' });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!form.username.trim()) {
      Toast.warning('请输入用户名');
      return;
    }
    try {
      setLoading(true);
      await apiCall(`/families/${familyId}/invite`, 'POST', form);
      Toast.success('邀请成功');
      setForm({ username: '', role: 'member' });
    } catch (error) {
      Toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card title={<Title heading={4}>邀请成员</Title>} style={{ maxWidth: 500 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <div style={{ marginBottom: 8 }}><Text strong>用户名</Text></div>
          <Input
            placeholder="请输入要邀请的用户名"
            value={form.username}
            onChange={(val) => setForm({ ...form, username: val })}
            style={{ width: '100%' }}
          />
        </div>
        <div>
          <div style={{ marginBottom: 8 }}><Text strong>角色</Text></div>
          <Select
            value={form.role}
            onChange={(val) => setForm({ ...form, role: val })}
            style={{ width: '100%' }}
          >
            <Select.Option value="member">家庭成员（全部权限）</Select.Option>
            <Select.Option value="visitor">外部访客（仅点餐）</Select.Option>
          </Select>
        </div>
        <Button theme="solid" type="primary" loading={loading} onClick={handleSubmit} style={{ marginTop: 16 }}>
          发送邀请
        </Button>
      </div>
    </Card>
  );
}

// 通过邀请码加入表单组件
function JoinByCodeForm({ onJoin }) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);

  const handleJoin = async () => {
    if (!code.trim()) {
      Toast.warning('请输入邀请码');
      return;
    }
    setLoading(true);
    await onJoin(code);
    setCode('');
    setLoading(false);
  };

  return (
    <Space>
      <Input
        placeholder="输入邀请码"
        value={code}
        onChange={setCode}
        style={{ width: 200 }}
        onEnterPress={handleJoin}
      />
      <Button theme="solid" type="secondary" loading={loading} onClick={handleJoin}>
        加入家庭
      </Button>
    </Space>
  );
}