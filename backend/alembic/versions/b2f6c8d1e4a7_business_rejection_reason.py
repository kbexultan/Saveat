"""Store why a business registration was rejected.

Additive only: a nullable column, existing rows stay as they are.
"""
from alembic import op
import sqlalchemy as sa

revision = "b2f6c8d1e4a7"
down_revision = "9d4e2b7a1c35"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("businesses", sa.Column("rejection_reason", sa.Text(), nullable=True))


def downgrade():
    op.drop_column("businesses", "rejection_reason")
