# Wegwerf-VAPID-Schlüssel nur für den Test, als docker-run-Argumente
import base64
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import serialization
k = ec.generate_private_key(ec.SECP256R1())
b = lambda x: base64.urlsafe_b64encode(x).rstrip(b'=').decode()
pub = k.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
priv = k.private_numbers().private_value.to_bytes(32, 'big')
print(f'-e VAPID_PUBLIC_KEY={b(pub)} -e VAPID_PRIVATE_KEY={b(priv)} -e VAPID_SUBJECT=mailto:test@example.test')
