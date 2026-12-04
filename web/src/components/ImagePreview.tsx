import { useEffect, useState } from 'react';
import { API_BASE } from '../constants';

interface ImagePreviewProps {
  workspaceId: string | null;
  filePath: string;
}

export function ImagePreview({ workspaceId, filePath }: ImagePreviewProps) {
  const [failed, setFailed] = useState(false);
  const url = workspaceId
    ? `${API_BASE}/api/asset?workspaceId=${encodeURIComponent(workspaceId)}&path=${encodeURIComponent(filePath)}`
    : '';
  const name = filePath.split(/[\\/]/).pop() || filePath;

  useEffect(() => {
    setFailed(false);
  }, [url]);

  return (
    <div className="image-preview">
      {failed ? (
        <div className="image-preview-error">
          无法加载图片（文件可能过大或格式不受支持）
        </div>
      ) : (
        <img src={url} alt={name} onError={() => setFailed(true)} />
      )}
    </div>
  );
}
