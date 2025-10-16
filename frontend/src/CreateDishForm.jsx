import { useState } from 'react';
import { Card, Typography, Input, TextArea, InputNumber, Button, Space, Toast, Image, Spin } from '@douyinfe/semi-ui';

const {Text, Title} = Typography;

function CreateDishForm({ familyId, apiCall, onSuccess }) {
  const [form, setForm] = useState({
    name: '',
    description: '',
    ingredients: '',
    price: 0,
    image_url: ''
  });
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [mode, setMode] = useState('link'); // "link" | "upload" | "ai"
  const [aiPrompt, setAiPrompt] = useState('');

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      Toast.warning('请输入菜品名称');
      return;
    }
    try {
      setLoading(true);
      await apiCall(`/families/${familyId}/dishes`, 'POST', form);
      Toast.success('创建成功');
      onSuccess?.();
      setForm({ name: '', description: '', ingredients: '', price: 0, image_url: '' });
    } catch (error) {
      Toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  /** 上传文件到 MinIO */
  const handleUpload = async (file) => {
    try {
      setUploading(true);
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch('/api/images/upload', { method: 'POST', body: formData });
      const data = await res.json();
      if (data.url) {
        setForm({ ...form, image_url: data.url });
        Toast.success('图片上传成功');
      } else {
        Toast.error('图片上传失败');
      }
    } catch (err) {
      Toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card title={<Title heading={4}>创建新菜品</Title>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* 基本信息 */}
        <div>
          <div style={{ marginBottom: 8 }}><Text strong>菜品名称</Text></div>
          <Input
            placeholder="请输入菜品名称"
            value={form.name}
            onChange={(val) => setForm({ ...form, name: val })}
          />
        </div>

        <div>
          <div style={{ marginBottom: 8 }}><Text strong>菜品描述</Text></div>
          <TextArea
            placeholder="请输入菜品描述"
            value={form.description}
            onChange={(val) => setForm({ ...form, description: val })}
            rows={3}
          />
        </div>

        <div>
          <div style={{ marginBottom: 8 }}><Text strong>主要食材</Text></div>
          <Input
            placeholder="用逗号分隔，例如：鸡胸肉, 花生, 干辣椒"
            value={form.ingredients}
            onChange={(val) => setForm({ ...form, ingredients: val })}
          />
        </div>

        <div>
          <div style={{ marginBottom: 8 }}><Text strong>价格</Text></div>
          <InputNumber
            placeholder="请输入价格"
            value={form.price}
            onChange={(val) => setForm({ ...form, price: val })}
          />
        </div>

        {/* 图片选择 */}
        <div>
          <div style={{ marginBottom: 8 }}><Text strong>菜品图片</Text></div>
          <Space>
            <Button
              type={mode === 'link' ? 'primary' : 'tertiary'}
              onClick={() => setMode('link')}
            >
              链接
            </Button>
            <Button
              type={mode === 'upload' ? 'primary' : 'tertiary'}
              onClick={() => setMode('upload')}
            >
              上传
            </Button>
            <Button
              type={mode === 'ai' ? 'primary' : 'tertiary'}
              onClick={() => setMode('ai')}
            >
              AI生成
            </Button>
          </Space>

          <div style={{ marginTop: 12 }}>
            {mode === 'link' && (
              <Input
                placeholder="请输入图片URL"
                value={form.image_url}
                onChange={(val) => setForm({ ...form, image_url: val })}
              />
            )}

            {mode === 'upload' && (
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleUpload(e.target.files[0])}
              />
            )}
          </div>

          {uploading && (
            <div style={{ marginTop: 8 }}>
              <Spin tip="处理中..." />
            </div>
          )}

          {form.image_url && (
            <div style={{ marginTop: 12 }}>
              <Image src={form.image_url} width={180} height={180} />
            </div>
          )}
        </div>

        {/* 提交按钮 */}
        <Space style={{ marginTop: 16 }}>
          <Button theme="solid" type="primary" loading={loading} onClick={handleSubmit}>
            创建菜品
          </Button>
        </Space>
      </div>
    </Card>
  );
}

export default CreateDishForm;
