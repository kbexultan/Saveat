"""Store who cancelled an order and why.

Additive only: nullable columns. Orders cancelled earlier keep NULL.
"""
from alembic import op
import sqlalchemy as sa

revision = "c5a1e7d93b62"
down_revision = "b2f6c8d1e4a7"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("orders", sa.Column("cancelled_by", sa.String(20), nullable=True))
    op.add_column("orders", sa.Column("cancel_reason", sa.Text(), nullable=True))


def downgrade():
    op.drop_column("orders", "cancel_reason")
    op.drop_column("orders", "cancelled_by")
