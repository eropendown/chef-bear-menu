"""add invite code to families

Revision ID: a00aff590034
Revises: 
Create Date: 2025-10-16 11:48:09.087251

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a00aff590034'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade():
    op.add_column('families', sa.Column('invite_code', sa.String(), nullable=True))
    op.create_index('idx_families_invite_code', 'families', ['invite_code'], unique=True)


def downgrade():
    op.drop_index('idx_families_invite_code', table_name='families')
    op.drop_column('families', 'invite_code')
