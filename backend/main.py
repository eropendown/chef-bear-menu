import base64
import secrets
import string
import uuid
from io import BytesIO

from fastapi import FastAPI, Depends, HTTPException, status, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import create_engine, Column, Integer, String, Float, DateTime, ForeignKey, Boolean, Text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, Session, relationship
from pydantic import BaseModel, Field
from datetime import datetime, timedelta
from typing import Optional, List
import hashlib
import jwt
import os
from openai import OpenAI, AsyncOpenAI

from backend.utils.minio_client import upload_image

# 数据库配置
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://admin:a3mr6trh@localhost/postgres")
engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# JWT配置
SECRET_KEY = os.getenv("SECRET_KEY", "lbaix")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7天

# OpenAI配置（通义千问）
QWEN_API_KEY = os.getenv("QWEN_API_KEY", "")
QWEN_BASE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1"


# 数据库模型
class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    password_hash = Column(String)
    created_at = Column(DateTime, default=datetime.now)
    families = relationship("FamilyMember", back_populates="user")


class Family(Base):
    __tablename__ = "families"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    creator_id = Column(Integer, ForeignKey("users.id"))
    invite_code = Column(String, unique=True, index=True)
    created_at = Column(DateTime, default=datetime.now)
    members = relationship("FamilyMember", back_populates="family")
    dishes = relationship("Dish", back_populates="family")


class FamilyMember(Base):
    __tablename__ = "family_members"
    id = Column(Integer, primary_key=True, index=True)
    family_id = Column(Integer, ForeignKey("families.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    role = Column(String)  # "owner", "member", "visitor"
    joined_at = Column(DateTime, default=datetime.now)
    family = relationship("Family", back_populates="members")
    user = relationship("User", back_populates="families")


class Dish(Base):
    __tablename__ = "dishes"
    id = Column(Integer, primary_key=True, index=True)
    family_id = Column(Integer, ForeignKey("families.id"))
    name = Column(String)
    description = Column(Text)
    image_url = Column(String)
    ingredients = Column(Text)
    price = Column(Float)
    creator_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, default=datetime.now)
    updated_at = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    family = relationship("Family", back_populates="dishes")


class Order(Base):
    __tablename__ = "orders"
    id = Column(Integer, primary_key=True, index=True)
    family_id = Column(Integer, ForeignKey("families.id"))
    dish_id = Column(Integer, ForeignKey("dishes.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    quantity = Column(Integer, default=1)
    note = Column(Text)
    created_at = Column(DateTime, default=datetime.now)
    status = Column(String, default="pending")  # pending, completed, cancelled


# 创建表
Base.metadata.create_all(bind=engine)


# Pydantic模型
class UserCreate(BaseModel):
    username: str = Field(..., title="用户名")
    password: str = Field(..., title="密码")


class UserLogin(BaseModel):
    username: str
    password: str


class Token(BaseModel):
    access_token: str
    token_type: str


class DishCreate(BaseModel):
    name: str
    description: str
    ingredients: str
    price: float
    image_prompt: Optional[str] = None
    image_url: Optional[str] = None


class DishUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    ingredients: Optional[str] = None
    price: Optional[float] = None
    image_url: Optional[str] = None


class OrderCreate(BaseModel):
    dish_id: int
    quantity: int = 1
    note: Optional[str] = None


class FamilyCreate(BaseModel):
    name: str


class MemberInvite(BaseModel):
    username: str
    role: str  # "member" or "visitor"


class AIPrompt(BaseModel):
    prompt: str
    context: Optional[str] = None


# FastAPI应用
app = FastAPI(title="Chef Bear Menu")

# CORS配置
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

security = HTTPBearer()


# 工具函数
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()


def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security), db: Session = Depends(get_db)):
    token = credentials.credentials
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise HTTPException(status_code=401, detail="无效的认证凭证")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="无效的认证凭证")

    user = db.query(User).filter(User.username == username).first()
    if user is None:
        raise HTTPException(status_code=401, detail="用户不存在")
    return user


def generate_invite_code(length=8):
    """生成随机邀请码"""
    characters = string.ascii_uppercase + string.digits
    return ''.join(secrets.choice(characters) for _ in range(length))


@app.post("/api/register", response_model=Token)
def register(user: UserCreate, db: Session = Depends(get_db)):
    # 修复：添加输入验证
    if not user.username or not user.username.strip():
        raise HTTPException(status_code=400, detail="用户名不能为空")

    if not user.password or len(user.password) < 3:
        raise HTTPException(status_code=400, detail="密码长度至少3位")

    db_user = db.query(User).filter(User.username == user.username.strip()).first()
    if db_user:
        raise HTTPException(status_code=400, detail="用户名已存在")

    hashed_password = hash_password(user.password)
    new_user = User(username=user.username.strip(), password_hash=hashed_password)
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    access_token = create_access_token(data={"sub": user.username.strip()})
    return {"access_token": access_token, "token_type": "bearer"}


@app.post("/api/login", response_model=Token)
def login(user: UserLogin, db: Session = Depends(get_db)):
    db_user = db.query(User).filter(User.username == user.username).first()
    if not db_user or db_user.password_hash != hash_password(user.password):
        raise HTTPException(status_code=401, detail="用户名或密码错误")

    access_token = create_access_token(data={"sub": user.username})
    return {"access_token": access_token, "token_type": "bearer"}


@app.post("/api/families")
def create_family(family: FamilyCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # 生成唯一邀请码
    while True:
        invite_code = generate_invite_code()
        existing = db.query(Family).filter(Family.invite_code == invite_code).first()
        if not existing:
            break

    new_family = Family(
        name=family.name,
        creator_id=current_user.id,
        invite_code=invite_code  # 新增
    )
    db.add(new_family)
    db.commit()
    db.refresh(new_family)

    member = FamilyMember(family_id=new_family.id, user_id=current_user.id, role="owner")
    db.add(member)
    db.commit()

    return {
        "id": new_family.id,
        "name": new_family.name,
        "invite_code": new_family.invite_code,  # 新增
        "message": "家庭创建成功"
    }


@app.get("/api/families")
def get_families(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    members = db.query(FamilyMember).filter(FamilyMember.user_id == current_user.id).all()
    families = []
    for member in members:
        family = db.query(Family).filter(Family.id == member.family_id).first()
        families.append({
            "id": family.id,
            "name": family.name,
            "role": member.role,
            "invite_code": family.invite_code,  # 新增
            "created_at": family.created_at
        })
    return families


class JoinByCode(BaseModel):
    invite_code: str


@app.post("/api/families/join")
def join_family_by_code(
        join_data: JoinByCode,
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    # 查找家庭
    family = db.query(Family).filter(Family.invite_code == join_data.invite_code.upper()).first()
    if not family:
        raise HTTPException(status_code=404, detail="邀请码无效")

    # 检查是否已加入
    existing = db.query(FamilyMember).filter(
        FamilyMember.family_id == family.id,
        FamilyMember.user_id == current_user.id
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="您已经是该家庭的成员")

    # 添加为成员
    new_member = FamilyMember(
        family_id=family.id,
        user_id=current_user.id,
        role="member"
    )
    db.add(new_member)
    db.commit()

    return {
        "message": "加入成功",
        "family_id": family.id,
        "family_name": family.name
    }


@app.get("/api/families/{family_id}/invite-info")
def get_invite_info(
        family_id: int,
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    member = db.query(FamilyMember).filter(
        FamilyMember.family_id == family_id,
        FamilyMember.user_id == current_user.id
    ).first()

    if not member or member.role == "visitor":
        raise HTTPException(status_code=403, detail="无权限查看邀请信息")

    family = db.query(Family).filter(Family.id == family_id).first()
    if not family:
        raise HTTPException(status_code=404, detail="家庭不存在")

    return {
        "invite_code": family.invite_code,
        "invite_link": f"http://a284ee8d.natappfree.cc/api/join/{family.invite_code}"
    }


@app.post("/api/families/{family_id}/invite")
def invite_member(family_id: int, invite: MemberInvite, current_user: User = Depends(get_current_user),
                  db: Session = Depends(get_db)):
    member = db.query(FamilyMember).filter(
        FamilyMember.family_id == family_id,
        FamilyMember.user_id == current_user.id
    ).first()

    if not member or member.role not in ["owner", "member"]:
        raise HTTPException(status_code=403, detail="无权限邀请成员")

    invited_user = db.query(User).filter(User.username == invite.username).first()
    if not invited_user:
        raise HTTPException(status_code=404, detail="用户不存在")

    existing = db.query(FamilyMember).filter(
        FamilyMember.family_id == family_id,
        FamilyMember.user_id == invited_user.id
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="用户已在家庭中")

    new_member = FamilyMember(family_id=family_id, user_id=invited_user.id, role=invite.role)
    db.add(new_member)
    db.commit()

    return {"message": "邀请成功"}


@app.post("/api/images/upload")
async def upload_image_file(image: UploadFile = File(...)):
    url = upload_image(image)
    return {"url": url}


@app.post("/api/families/{family_id}/dishes")
def create_dish(
        family_id: int,
        name: str = Form(...),
        description: str = Form(""),
        ingredients: str = Form(""),
        price: float = Form(...),
        image: UploadFile = File(None),
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    member = db.query(FamilyMember).filter(
        FamilyMember.family_id == family_id,
        FamilyMember.user_id == current_user.id
    ).first()

    if not member or member.role == "visitor":
        raise HTTPException(status_code=403, detail="访客无权创建菜品")
    image_url = None
    if image:
        image_url = upload_image(image)

    new_dish = Dish(
        family_id=family_id,
        name=name,
        description=description,
        ingredients=ingredients,
        price=price,
        image_url=image_url or "",
        creator_id=current_user.id
    )
    db.add(new_dish)
    db.commit()
    db.refresh(new_dish)

    return {"id": new_dish.id, "message": "菜品创建成功"}


@app.get("/api/families/{family_id}/dishes")
def get_dishes(family_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    member = db.query(FamilyMember).filter(
        FamilyMember.family_id == family_id,
        FamilyMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(status_code=403, detail="无权限访问")

    dishes = db.query(Dish).filter(Dish.family_id == family_id).all()
    return [{
        "id": d.id,
        "name": d.name,
        "description": d.description if member.role != "visitor" else "",
        "image_url": d.image_url,
        "ingredients": d.ingredients if member.role != "visitor" else "",
        "price": d.price,
        "created_at": d.created_at,
        "creator_id": d.creator_id
    } for d in dishes]


@app.put("/api/dishes/{dish_id}")
def update_dish(dish_id: int, dish: DishUpdate, current_user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    db_dish = db.query(Dish).filter(Dish.id == dish_id).first()
    if not db_dish:
        raise HTTPException(status_code=404, detail="菜品不存在")

    member = db.query(FamilyMember).filter(
        FamilyMember.family_id == db_dish.family_id,
        FamilyMember.user_id == current_user.id
    ).first()

    if not member or member.role == "visitor":
        raise HTTPException(status_code=403, detail="无权限修改")

    if dish.name: db_dish.name = dish.name
    if dish.description: db_dish.description = dish.description
    if dish.ingredients: db_dish.ingredients = dish.ingredients
    if dish.price: db_dish.price = dish.price
    if dish.image_url: db_dish.image_url = dish.image_url

    db.commit()
    return {"message": "更新成功"}


@app.delete("/api/dishes/{dish_id}")
def delete_dish(dish_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db_dish = db.query(Dish).filter(Dish.id == dish_id).first()
    if not db_dish:
        raise HTTPException(status_code=404, detail="菜品不存在")

    member = db.query(FamilyMember).filter(
        FamilyMember.family_id == db_dish.family_id,
        FamilyMember.user_id == current_user.id
    ).first()

    if not member or member.role == "visitor":
        raise HTTPException(status_code=403, detail="无权限删除")

    db.delete(db_dish)
    db.commit()
    return {"message": "删除成功"}


@app.post("/api/orders")
def create_order(order: OrderCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    dish = db.query(Dish).filter(Dish.id == order.dish_id).first()
    if not dish:
        raise HTTPException(status_code=404, detail="菜品不存在")

    member = db.query(FamilyMember).filter(
        FamilyMember.family_id == dish.family_id,
        FamilyMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(status_code=403, detail="无权限下单")

    new_order = Order(
        family_id=dish.family_id,
        dish_id=order.dish_id,
        user_id=current_user.id,
        quantity=order.quantity,
        note=order.note
    )
    db.add(new_order)
    db.commit()

    return {"message": "下单成功"}


@app.get("/api/families/{family_id}/orders")
def get_orders(family_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    member = db.query(FamilyMember).filter(
        FamilyMember.family_id == family_id,
        FamilyMember.user_id == current_user.id
    ).first()

    if not member or member.role == "visitor":
        raise HTTPException(status_code=403, detail="访客无权查看订单")

    orders = db.query(Order).filter(Order.family_id == family_id).all()
    result = []
    for o in orders:
        dish = db.query(Dish).filter(Dish.id == o.dish_id).first()
        user = db.query(User).filter(User.id == o.user_id).first()
        result.append({
            "id": o.id,
            "dish_name": dish.name,
            "quantity": o.quantity,
            "note": o.note,
            "user": user.username,
            "status": o.status,
            "created_at": o.created_at
        })
    return result


@app.post("/api/ai/chat")
def ai_chat(prompt: AIPrompt, current_user: User = Depends(get_current_user)):
    if not QWEN_API_KEY:
        raise HTTPException(status_code=500, detail="AI服务未配置")

    try:
        client = OpenAI(api_key=QWEN_API_KEY, base_url=QWEN_BASE_URL)

        messages = [
            {"role": "system",
             "content": "你是一个专业的家庭菜谱助手，帮助用户创建和管理菜品。请用中文回答，提供实用的烹饪建议。"}
        ]

        if prompt.context:
            messages.append({"role": "user", "content": f"上下文信息：{prompt.context}"})

        messages.append({"role": "user", "content": prompt.prompt})

        response = client.chat.completions.create(
            model="qwen-plus",
            messages=messages
        )

        return {"response": response.choices[0].message.content}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI服务错误: {str(e)}")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8080)