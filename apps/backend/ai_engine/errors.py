class CBIRError(Exception):
    code = "SEARCH_UNAVAILABLE"


class InvalidImage(CBIRError):
    code = "INVALID_IMAGE"


class UnsupportedFormat(CBIRError):
    code = "UNSUPPORTED_FORMAT"


class ImageTooLarge(CBIRError):
    code = "IMAGE_TOO_LARGE"


class ModelUnavailable(CBIRError):
    code = "MODEL_UNAVAILABLE"
